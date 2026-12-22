const base = "https://github.com/";
export const setupDescription = "Achmage Slides Ultra 6 · Personal slides";

export function wizardLinks(repository: string, login: string) {
  const name = repository.trim() || "ultraslide", owner = login.trim();
  if (!/^[\w.-]{1,100}$/.test(name) || /^\.+$/.test(name))
    throw Error("저장소 이름은 영문, 숫자, 점, 밑줄, 하이픈으로 입력하세요.");
  if (owner && !/^[A-Za-z0-9-]{1,39}$/.test(owner))
    throw Error("GitHub 계정 이름만 입력하세요. 주소와 @는 빼 주세요.");
  const repo = new URLSearchParams({name, visibility: "public", description: setupDescription});
  if (owner) repo.set("owner", owner);
  const pat = (setup: boolean) => {
    const params = new URLSearchParams({name: ((setup ? "Ultra Setup " : "Ultra Publish ") + name).slice(0,40), contents:"write"});
    if (owner) params.set("target_name",owner);
    if (setup) {
      params.set("expires_in","1");
      params.set("administration","write");
      params.set("pages","write");
    }
    return base + "settings/personal-access-tokens/new?" + params.toString();
  };
  return {name, owner, repository: base + "new?" + repo.toString(), setup: pat(true), publish: pat(false)};
}

export function checkOwner(expected: string, login: string) {
  if (expected && expected.toLowerCase() !== login.toLowerCase())
    throw Error("토큰의 GitHub 계정이 다릅니다. 소유자와 Resource owner를 확인하세요.");
}
