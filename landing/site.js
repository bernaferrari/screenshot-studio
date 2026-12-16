const notice = document.querySelector("#notice");
let timer;
for (const button of document.querySelectorAll(".cmd")) {
  button.addEventListener("click", async () => {
    const code = button.querySelector("code");
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.classList.add("done");
      const icon = button.querySelector("use");
      icon.setAttribute("href", "#check");
      notice.textContent = "Command copied";
      setTimeout(() => {
        icon.setAttribute("href", "#copy");
        button.classList.remove("done");
      }, 1800);
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      notice.textContent = "Select and copy the command";
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      notice.textContent = "";
    }, 1800);
  });
}
for (const group of document.querySelectorAll("[data-set]")) {
  const panel = document.getElementById(group.dataset.set);
  const images = panel.querySelectorAll("img");
  for (const button of group.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      if (button.ariaPressed === "true") return;
      const choice = button.dataset.option;
      for (const item of group.children)
        item.setAttribute("aria-pressed", String(item === button));
      if (panel.id === "studio") {
        images[0].src = "images/" + choice + ".webp";
        images[0].alt = button.textContent + " in the Screenshot Studio editor";
      } else if (panel.id === "theme") {
        images.forEach((image, i) => {
          image.src =
            "images/" +
            choice +
            "-" +
            ["01-home", "02-coverage", "03-channels"][i] +
            ".webp";
          image.alt =
            ["Home", "Coverage", "Channels"][i] +
            " screen in " +
            button.textContent;
        });
      } else {
        images[1].src = "images/" + choice + ".webp";
        images[1].alt = "Calcula in " + button.textContent;
      }
    });
  }
}
