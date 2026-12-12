// esbuild embeds the plates as data URLs for offline preview and export.
declare module "*.webp" {
  const uri: string;
  export default uri;
}
