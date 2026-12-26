// Inline the badges so they also work in the standalone HTML edition.
const symbols = import.meta.glob("./symbols/*.webp", {
  eager: true,
  query: "?inline",
  import: "default",
});

export function clubSymbol(name) {
  const src = symbols[`./symbols/${name}.webp`];
  return src ? `<img class="clubSymbol" src="${src}" alt="">` : "";
}
