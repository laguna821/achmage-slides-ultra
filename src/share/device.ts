import type { Repo } from "./github";

// This module runs only in the user's own HTTPS Studio. A password protects
// data at rest. Scripts served by this origin must themselves be trusted.
export class DeviceError extends Error {
  constructor(readonly code: "password" | "token" | "expired" | "draft" | "storage" | "concurrent", message: string) {
    super(message);
  }
}

type Box = { iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer };
type Credentials = Box & { salt: string };
type Payload = { token: string; secret: number[] };
type DraftRecord = Box & { tag: string };
export type Draft = { snapshot: unknown; tag: string | null };
export interface Session {
  readonly token: string;
  readonly key: CryptoKey;
  readonly generation: string;
}

const text = new TextEncoder();
const identity = "registration";
const records = "protected";
const expired = () => new DeviceError("expired", "기기 등록이 변경되었습니다. 다시 잠금을 풀어 주세요.");
const inaccessible = () => new DeviceError("storage", "기기 저장소를 사용할 수 없습니다. 브라우저의 사이트 데이터 설정과 남은 공간을 확인하세요.");
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("");

function draftId(deck: string, revision?: string) {
  if (!/^[0-9a-f]{16}$/.test(deck) || (revision !== undefined && !/^[0-9a-f]{16}$/.test(revision)))
    throw new DeviceError("draft", "슬라이드의 주소와 버전을 확인할 수 없습니다.");
  return "draft:" + deck + ":" + (revision ?? "");
}

function validateToken(token: string) {
  if (!/^github_pat_[a-zA-Z0-9_]{16,240}$/.test(token))
    throw new DeviceError("token", "이 저장소에만 쓸 수 있는 GitHub 세분화 토큰을 입력하세요.");
}

function validatePassword(password: string) {
  if (password.trim().length < 12 || password.length > 256 || password.startsWith("github_pat_"))
    throw new DeviceError("password", "편집 비밀번호는 앞뒤 공백을 제외하고 12자 이상, 전체 256자 이내로 입력하세요.");
}

async function passwordKey(password: string, salt: string) {
  validatePassword(password);
  const material = await crypto.subtle.importKey("raw", text.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt: text.encode(salt) },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

async function seal(key: CryptoKey, context: string, value: unknown): Promise<Box> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: text.encode(context) }, key, text.encode(JSON.stringify(value)),
  );
  return { iv, bytes };
}

async function unseal(key: CryptoKey, context: string, box: Box): Promise<unknown> {
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: box.iv, additionalData: text.encode(context) }, key, box.bytes,
  );
  return JSON.parse(new TextDecoder().decode(raw)) as unknown;
}

function payload(value: unknown): value is Payload {
  if (!value || typeof value !== "object" || !("token" in value) || typeof value.token !== "string") return false;
  return "secret" in value && Array.isArray(value.secret) && value.secret.length === 32 &&
    value.secret.every((item: unknown) => typeof item === "number" && Number.isInteger(item) && item >= 0 && item <= 255);
}

async function openCredentials(scope: string, record: Credentials, password: string) {
  const key = await passwordKey(password, record.salt);
  try {
    const value = await unseal(key, scope, record);
    if (payload(value)) return value;
  } catch {
    // Do not disclose whether the password or the protected record was wrong.
  }
  throw new DeviceError("password", "비밀번호가 맞지 않거나 이 브라우저의 등록 정보가 손상되었습니다.");
}

// Web Crypto is asynchronous. Finish it before opening a write transaction,
// then compare both registration and draft generations inside the transaction.
export class DeviceStore {
  private constructor(
    private readonly db: IDBDatabase,
    readonly scope: string,
    private readonly verify: (token: string) => Promise<void>,
  ) {}

  static async open(repo: Repo, verify: (token: string) => Promise<void>) {
    const scope = "ultra-studio-v1:" + JSON.stringify([repo.owner.toLowerCase(), repo.id, repo.name, repo.branch, repo.root]);
    if (!isSecureContext || !crypto.subtle) throw inaccessible();
    try {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(scope, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(records);
        req.onerror = req.onblocked = () => reject(inaccessible());
        req.onsuccess = () => {
          const connection = req.result;
          connection.onversionchange = () => connection.close();
          resolve(connection);
        };
      });
      return new DeviceStore(db, scope, verify);
    } catch {
      throw inaccessible();
    }
  }

  close() { this.db.close(); }

  private transaction<T>(mode: IDBTransactionMode, run: (
    store: IDBObjectStore, registration: Credentials | undefined,
    done: (value: T) => void, fail: (error: DeviceError) => void,
  ) => void) {
    return new Promise<T>((resolve, reject) => {
      let value: T;
      let tx: IDBTransaction;
      try {
        tx = this.db.transaction(records, mode);
        tx.onabort = () => reject(inaccessible());
        tx.oncomplete = () => resolve(value);
        const store = tx.objectStore(records);
        const req = store.get(identity);
        const abort = (error: DeviceError) => { reject(error); tx.abort(); };
        req.onsuccess = () => {
          try {
            run(store, req.result as Credentials | undefined, v => { value = v; }, abort);
          } catch {
            abort(inaccessible());
          }
        };
      } catch {
        reject(inaccessible());
      }
    });
  }

  private registration() {
    return this.transaction<Credentials | undefined>("readonly", (_, record, done) => done(record));
  }

  async enrolled() { return (await this.registration()) !== undefined; }

  async assertActive(session: Session) {
    if ((await this.registration())?.salt !== session.generation) throw expired();
  }

  private async register(password: string, data: Payload, expected?: string) {
    const salt = nonce();
    const box = await seal(await passwordKey(password, salt), this.scope, data);
    await this.transaction<void>("readwrite", (store, current, done, fail) => {
      if (current?.salt !== expected) return fail(expired());
      const entry: Credentials = { salt, ...box };
      store.put(entry, identity);
      done();
    });
    return salt;
  }

  async authorize(mode: "enroll" | "unlock", password: string, token?: string): Promise<Session> {
    const current = await this.registration();
    if ((mode === "unlock") !== !!current) throw expired();
    const data = current
      ? await openCredentials(this.scope, current, password)
      : { token: token ?? "", secret: Array.from(crypto.getRandomValues(new Uint8Array(32))) };
    if (token) data.token = token;
    validateToken(data.token);
    if (!current) validatePassword(password);
    await this.verify(data.token);
    const generation = current && !token ? current.salt : await this.register(password, data, current?.salt);
    const key = await crypto.subtle.importKey("raw", Uint8Array.from(data.secret), "AES-GCM", false, ["encrypt", "decrypt"]);
    const session = { token: data.token, key, generation };
    await this.assertActive(session);
    return session;
  }

  async changePassword(session: Session, password: string, replacement: string) {
    const current = await this.registration();
    if (!current || current.salt !== session.generation) throw expired();
    const data = await openCredentials(this.scope, current, password);
    await this.verify(data.token);
    // Re-wrap the independent data key. Draft ciphertext never has to move.
    await this.register(replacement, data, current.salt);
  }

  async forget() {
    await this.transaction<void>("readwrite", (store, _, done) => { store.clear(); done(); });
  }

  async revisions(session: Session, deck: string) {
    const prefix = draftId(deck);
    return this.transaction<string[]>("readonly", (store, current, done, fail) => {
      if (current?.salt !== session.generation) return fail(expired());
      const req = store.getAllKeys(IDBKeyRange.bound(prefix, prefix + "\uffff"));
      req.onsuccess = () => done(req.result.flatMap(key => typeof key === "string" ? [key.slice(prefix.length)] : []));
    });
  }

  async load(session: Session, deck: string, revision: string): Promise<Draft> {
    const id = draftId(deck, revision);
    const record = await this.transaction<DraftRecord | undefined>("readonly", (store, current, done, fail) => {
      if (current?.salt !== session.generation) return fail(expired());
      const req = store.get(id);
      req.onsuccess = () => done(req.result as DraftRecord | undefined);
    });
    if (!record) return { snapshot: undefined, tag: null };
    try {
      const snapshot = await unseal(session.key, this.scope + id + ":" + record.tag, record);
      return { snapshot, tag: record.tag };
    } catch {
      throw new DeviceError("draft", "이 버전의 초안을 열 수 없어 덮어쓰기를 중단했습니다.");
    }
  }

  // An undefined snapshot is a compare-and-delete, used after a confirmed save.
  async save(session: Session, deck: string, revision: string, snapshot: unknown, previous: string | null) {
    const id = draftId(deck, revision);
    const tag = nonce();
    const box = snapshot === undefined ? null : await seal(session.key, this.scope + id + ":" + tag, snapshot);
    return this.transaction<string | null>("readwrite", (store, current, done, fail) => {
      if (current?.salt !== session.generation) return fail(expired());
      const req = store.get(id);
      req.onsuccess = () => {
        const existing = req.result as DraftRecord | undefined;
        if ((existing?.tag ?? null) !== previous)
          return fail(new DeviceError("concurrent", "다른 탭에서 이 초안을 수정했습니다. 현재 변경을 파일로 보관한 후 다시 열어 주세요."));
        try {
          if (box) store.put({ ...box, tag }, id);
          else store.delete(id);
          done(box ? tag : null);
        } catch {
          fail(inaccessible());
        }
      };
    });
  }
}
