// Progressive enhancements only; every feature works without JavaScript.
(() => {
  // Share: Web Share API, else copy the link.
  for (const btn of document.querySelectorAll("[data-share]")) {
    btn.hidden = false;
    btn.addEventListener("click", async () => {
      const url = btn.getAttribute("data-share");
      const text = btn.getAttribute("data-share-text") || "";
      try {
        if (navigator.share) await navigator.share({ url, text });
        else {
          await navigator.clipboard.writeText(url);
          btn.setAttribute("title", "Bağlantı kopyalandı");
          btn.setAttribute("aria-label", "Bağlantı kopyalandı");
        }
      } catch {}
    });
  }
  // Confirm destructive actions.
  for (const form of document.querySelectorAll("form[data-confirm]")) {
    form.addEventListener("submit", (e) => {
      if (!window.confirm(form.getAttribute("data-confirm"))) e.preventDefault();
    });
  }
  // Character counter (Unicode code points, matching the server rule).
  for (const ta of document.querySelectorAll("textarea[data-counter]")) {
    const max = Number(ta.getAttribute("maxlength")) || 2000;
    ta.removeAttribute("maxlength");
    const out = document.createElement("p");
    out.className = "hint";
    out.setAttribute("aria-live", "polite");
    ta.insertAdjacentElement("afterend", out);
    const update = () => {
      const n = [...ta.value].length;
      out.textContent = `${n} / ${max}`;
      out.style.color = n > max ? "var(--danger-text)" : "";
    };
    ta.addEventListener("input", update);
    update();
  }
  // Close <details> menus when clicking elsewhere.
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll("details.menu[open]")) {
      if (!d.contains(e.target)) d.removeAttribute("open");
    }
  });
})();
