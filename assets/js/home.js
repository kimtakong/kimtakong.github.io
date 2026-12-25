/* The home page's behaviour: figure 1, the record filter, the lightbox, the section marker in the top bar. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* Anchors of the earlier home page now live on the CV page. */
  const moved = ["about-me", "selected-projects", "yard-simulator-demo", "research-interests", "news", "publications", "journal-articles", "soft-lifo", "conference-presentations", "thesis", "patents", "talks-and-demonstrations", "research-projects", "software", "honors-and-awards", "education", "work-experience", "skills-and-certifications"];
  const hash = decodeURIComponent(location.hash.slice(1));
  if (moved.includes(hash) && !document.getElementById(hash)) { location.replace("cv.html#" + hash); return; }

  /* ---- Records: filter, and open one by its address ---- */
  const recs = $$(".rec"), filters = $$(".filter button");
  function filter(type) {
    filters.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === type)));
    recs.forEach((r) => { r.hidden = !!type && r.dataset.type !== type; });
  }
  filters.forEach((b) => b.addEventListener("click", () => filter(b.dataset.type)));
  function reveal(id, push) {
    const el = document.getElementById(id);
    if (!el || !/^[rp]-/.test(id)) return;
    if (el.hidden) filter("");
    const d = $("details", el);
    if (d) d.open = true;
    $$(".is-hit").forEach((x) => x.classList.remove("is-hit"));
    el.classList.add("is-hit");
    if (push) history.replaceState(null, "", "#" + id);
    el.scrollIntoView({ block: d ? "start" : "center", behavior: calm.matches ? "auto" : "smooth" });
    const focus = $("summary", el);
    if (focus) focus.focus({ preventScroll: true });
  }
  addEventListener("hashchange", () => reveal(decodeURIComponent(location.hash.slice(1))));
  if (hash) reveal(hash);

  /* ---- Figure 1: the record yard ---- */
  const stage = $("[data-yard]"), data = $("#yard-data");
  if (stage && data && window.recordYard) {
    const records = JSON.parse(data.textContent);
    const out = { date: $(".yard__date"), title: $(".yard__title"), why: $(".yard__why"), open: $(".yard__open") };
    const keys = document.createElement("ul");
    keys.className = "yard__keys";
    let ready = false;
    const yard = window.recordYard(stage, records, (r, n, by) => {
      out.date.textContent = r.date;
      out.title.textContent = r.title;
      out.why.textContent = by === "rest" ? "다음에 쌓일 상자를 크레인이 들고 있습니다. 다른 상자도 골라 보세요."
        : n ? `꺼내려면 위에 쌓인 ${n}개를 먼저 옮겨야 합니다.`
        : "맨 위에 있어 바로 꺼낼 수 있습니다.";
      out.open.href = r.href;
      out.open.setAttribute("aria-label", `${r.title} 자세히 보기`);
      if (ready) mark(r);
    });

    /* the keyboard and screen readers get the same figure as a list box */
    keys.setAttribute("role", "listbox");
    keys.setAttribute("aria-label", "이력 야드. 화살표 키로 이력을 고르고 엔터 키로 엽니다.");
    yard.records.forEach((r) => {
      const li = document.createElement("li");
      li.id = "y-" + r.id; li.setAttribute("role", "option"); li.textContent = `${r.date} ${r.title}`;
      keys.append(li);
    });
    stage.append(keys);
    keys.tabIndex = 0;
    function mark(r) {
      keys.setAttribute("aria-activedescendant", "y-" + r.id);
      [...keys.children].forEach((li) => li.setAttribute("aria-selected", String(li.id === "y-" + r.id)));
    }
    ready = true;
    mark(yard.current());
    const go = () => reveal(yard.current().href.slice(1), true);
    keys.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -99, End: 99 }[e.key];
      if (d) { e.preventDefault(); touched = true; yard.step(d, "key"); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
    });

    let touched = false, lastPointer = "mouse", timer = 0;
    stage.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const i = yard.hit(e);
      stage.classList.toggle("on-box", i >= 0);
      if (i >= 0) { touched = true; clearTimeout(timer); yard.choose(i, "pointer"); }
    });
    stage.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; });
    stage.addEventListener("click", (e) => {
      const i = yard.hit(e);
      if (i < 0) return;
      touched = true;
      yard.choose(i, "pointer");
      if (lastPointer === "mouse") go(); // a finger chooses first, then opens with the link under the figure
    });

    /* once, when it is first seen: one container is asked for, and the ones above it are lifted off */
    if (!calm.matches && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const deep = yard.records.find((r) => r.id === "tech-exchange-2026") || yard.records[0];
        timer = setTimeout(() => {
          if (touched) return;
          yard.pick(deep.id, "pointer");
          timer = setTimeout(() => { if (!touched) yard.choose(-1, "rest"); }, 3200);
        }, 1400);
      }, { threshold: 0.6 });
      io.observe(stage);
    }
  }

  /* ---- Lightbox ---- */
  const box = $(".lightbox");
  if (box && box.showModal) {
    const img = document.createElement("img"), cap = $("figcaption", box);
    cap.before(img);
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[data-zoom]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      const small = $("img", a);
      img.src = a.href;
      img.alt = small ? small.alt : a.dataset.zoom;
      cap.textContent = a.dataset.zoom;
      box.showModal();
    });
    box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
    box.addEventListener("close", () => { img.removeAttribute("src"); });
  }

  /* ---- Which section is on screen ---- */
  const links = $$(".bar__nav a");
  if (links.length && "IntersectionObserver" in window) {
    const ids = links.map((a) => a.hash.slice(1)), seen = new Set();
    let atEnd = false; // the last section is too short to reach the band, so the foot of the page stands in for it
    const show = () => {
      const now = atEnd ? ids[ids.length - 1] : ids.filter((id) => seen.has(id)).pop();
      links.forEach((a, i) => (ids[i] === now ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    };
    const band = new IntersectionObserver((es) => { es.forEach((e) => seen[e.isIntersecting ? "add" : "delete"](e.target.id)); show(); }, { rootMargin: "-35% 0px -60% 0px" });
    ids.forEach((id) => { const el = document.getElementById(id); if (el) band.observe(el); });
    new IntersectionObserver(([e]) => { atEnd = e.isIntersecting; show(); }).observe($(".foot"));
  }
})();
