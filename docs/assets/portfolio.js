// Social links are always visible at desktop widths and live in a disclosure on phones.
const desktop = matchMedia("(min-width: 800px)");
const contacts = document.querySelector("details");
function setNavigation() {
  contacts.open = desktop.matches;
}
setNavigation();
desktop.addEventListener("change", setNavigation);
document.addEventListener("click", (event) => {
  if (!desktop.matches && !contacts.contains(event.target))
    contacts.open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && contacts.open && !desktop.matches) {
    contacts.open = false;
    contacts.querySelector("summary").focus();
  }
});

// Preserve normal hash navigation and browser history, even on a direct link.
const gallery = document.getElementById("gallery");
// The published image server returned different encodings for Safari.
// Keep the regular srcset as the default for other engines and without JS.
if (navigator.vendor === "Apple Computer, Inc.") {
  gallery.querySelectorAll("img[data-webkit-srcset]").forEach((image) => {
    image.srcset = image.dataset.webkitSrcset;
  });
}
const cue = document.querySelector(".scroll-cue");
let previousY = window.scrollY;
function followScroll() {
  const y = window.scrollY;
  if (y !== previousY) cue.classList.toggle("down", y > previousY && y > 0);
  if (y > 50) gallery.classList.add("entered");
  previousY = y;
}
window.addEventListener("scroll", followScroll, { passive: true });
followScroll();

const clips = Array.from(gallery.querySelectorAll("video"));
const nearby = new Set();
// On narrow screens, avoid splitting a slow connection between four
// large downloads while the very first visible clip is still buffering.
const first = clips[0];
let prioritizing = first && window.innerWidth < 780;
function releaseQueue() {
  if (!prioritizing) return;
  prioritizing = false;
  window.removeEventListener("scroll", checkPriority);
  first.removeEventListener("timeupdate", checkPriority);
  nearby.forEach(updateVideo);
}
function checkPriority() {
  if (first.currentTime > 0 || first.getBoundingClientRect().bottom <= 0)
    releaseQueue();
}
if (prioritizing) {
  first.addEventListener("timeupdate", checkPriority);
  first.addEventListener("error", releaseQueue, { once: true });
  window.addEventListener("scroll", checkPriority, { passive: true });
  setTimeout(releaseQueue, 12000);
}
function updateVideo(clip) {
  if (nearby.has(clip) && !document.hidden) {
    if (prioritizing && clip !== first) {
      const rect = first.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < innerHeight) return;
    }
    clip.muted = true;
    clip.play().catch(() => {
      /* Browsers in low-power mode may retain the poster. */
      if (clip === first) releaseQueue();
    });
  } else clip.pause();
}
if ("IntersectionObserver" in window) {
  // Fetch the lightweight still a little earlier than the clip itself.
  const posters = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.poster = target.dataset.poster;
        posters.unobserve(target);
      }
    },
    { rootMargin: "380px 0px" },
  );
  clips
    .filter((clip) => clip.dataset.poster)
    .forEach((clip) => posters.observe(clip));
  // The full architecture film opens on blank paper. Wait for the drawing
  // to be visible so the first scene doesn't play underneath the intro.
  function watchClips(minimum, rootMargin) {
    return new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          if (item.isIntersecting && item.intersectionRatio >= minimum)
            nearby.add(item.target);
          else nearby.delete(item.target);
          updateVideo(item.target);
        }
      },
      { rootMargin, threshold: minimum },
    );
  }
  const player = watchClips(0, "200px 0px");
  const inView = watchClips(0.5, "0px");
  for (const clip of clips) {
    if (!clip.hasAttribute("data-start-in-view")) {
      player.observe(clip);
      continue;
    }
    // Let the still dissolve into the first few blank frames only once.
    // If autoplay is unavailable, leave the poster in place.
    if (clip.poster && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const cover = new Image();
      cover.alt = "";
      cover.src = clip.poster;
      Object.assign(cover.style, {
        position: "absolute",
        inset: "0",
        pointerEvents: "none",
      });
      clip.after(cover);
      clip.addEventListener("playing", () => {
        const fade = cover.animate([{ opacity: 1 }, { opacity: 0 }], 240);
        fade.onfinish = fade.oncancel = () => cover.remove();
      }, { once: true });
    }
    inView.observe(clip);
  }
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const item of entries)
        if (item.isIntersecting) {
          item.target.classList.add("shown");
          reveal.unobserve(item.target);
        }
    },
    { threshold: 0.5 },
  );
  gallery.querySelectorAll(".reveal").forEach((item) => reveal.observe(item));
  gallery.classList.add("observing");
} else {
  clips.forEach((clip) => {
    if (clip.dataset.poster) clip.poster = clip.dataset.poster;
    nearby.add(clip);
    updateVideo(clip);
  });
}
document.addEventListener("visibilitychange", () =>
  nearby.forEach(updateVideo),
);
window.addEventListener("pageshow", () => nearby.forEach(updateVideo));
