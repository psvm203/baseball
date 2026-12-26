const styles = 5;

// Set a heading like letters cut out of different magazines.
export function cutout(heading, text) {
  heading.ariaLabel = text;
  let last = -1;
  const words = text.split(" ").map((word) => {
    const box = document.createElement("span");
    box.className = "word";
    box.ariaHidden = "true";
    [...word].forEach((letter, i) => {
      // The same title always looks the same, and neighbors never match.
      let style = (letter.codePointAt(0) + i) % styles;
      if (style === last) style = (style + 1) % styles;
      last = style;
      const cut = document.createElement("i");
      cut.className = "cut" + style;
      cut.textContent = letter;
      box.append(cut);
    });
    return box;
  });
  heading.replaceChildren(...words.flatMap((word) => [word, " "]).slice(0, -1));
}
