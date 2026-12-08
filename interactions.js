"use strict";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const pointerHover = window.matchMedia("(hover: hover) and (pointer: fine)");
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const modulo = (value, length) => ((value % length) + length) % length;

async function typeTitle() {
  const title = document.querySelector(".hero-title");
  const artwork = title.querySelector("img");
  const word = title.textContent.trim();
  if (reduceMotion.matches || !artwork.animate || !word) {
    delete artwork.dataset.printing;
    return;
  }
  const font = '171px "Hammersmith One"';
  try {
    await document.fonts.load(font, word);
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return;
    context.font = font;
    const letters = Array.from(word);
    const fullWidth = context.measureText(word).width;
    const keyframes = [{ clipPath: "inset(0 100% 0 0)", offset: 0, easing: "steps(1, end)" }];
    letters.forEach((_, index) => {
      const prefix = letters.slice(0, index + 1).join("");
      const visible = index === letters.length - 1 ? 1 : context.measureText(prefix).width / fullWidth;
      keyframes.push({
        clipPath: `inset(0 ${100 * (1 - clamp(visible, 0, 1))}% 0 0)`,
        offset: (index + 1) / letters.length,
        easing: "steps(1, end)",
      });
    });
    const animation = artwork.animate(keyframes, { duration: 850, delay: 90, fill: "both" });
    await animation.finished;
    animation.cancel();
  } catch {
    // The Figma artwork remains readable if a font or an animation is unavailable.
  } finally {
    delete artwork.dataset.printing;
  }
}

typeTitle();

const preview = document.querySelector(".preview");
const previewContent = preview.querySelector(".preview-content");
const previewImage = preview.querySelector(".preview-image");
const previewLabel = document.getElementById("preview-label");
const closeButton = preview.querySelector(".preview-close");
let previewSource = null;
let previewAnimation = null;
let closingPreview = false;

function previewWidth(kind, ratio, startingWidth) {
  const limit = Math.min(
    window.innerWidth * (kind === "collateral" ? 0.80 : 0.78),
    window.innerHeight * 0.76 * ratio,
    kind === "commerce" ? 475 : 590,
  );
  if (kind === "collateral") return limit;
  const multiplier = kind === "package" ? 2 : 1.40;
  const minimum = kind === "package" ? 225 : 220;
  return Math.min(limit, Math.max(startingWidth * multiplier, minimum));
}

function openPreview(button) {
  if (preview.open || typeof preview.showModal !== "function") return;
  const image = button.querySelector("img");
  if (!image) return;

  const from = button.getBoundingClientRect();
  const ratio = (image.naturalWidth || Number(image.width)) / (image.naturalHeight || Number(image.height));
  if (!Number.isFinite(ratio) || ratio <= 0 || from.width === 0) return;

  const kind = button.dataset.preview;
  const width = previewWidth(kind, ratio, from.width);
  previewSource = button;
  closingPreview = false;
  previewLabel.textContent = button.getAttribute("aria-label");
  previewImage.src = image.currentSrc || image.src;
  previewImage.alt = button.getAttribute("aria-label");
  previewContent.style.width = width + "px";
  previewContent.style.height = width / ratio + "px";
  preview.showModal();
  document.documentElement.classList.add("preview-open");
  button.classList.add("is-previewed");

  if (reduceMotion.matches || !previewContent.animate) return;

  const to = previewContent.getBoundingClientRect();
  const offsetX = from.left + from.width / 2 - to.left - to.width / 2;
  const offsetY = from.top + from.height / 2 - to.top - to.height / 2;
  const initialScale = Math.min(from.width / to.width, from.height / to.height);
  const angle = Number(button.dataset.straighten || 0);
  previewContent.style.transformOrigin = "center";
  previewAnimation = previewContent.animate([
    { transform: `translate(${offsetX}px, ${offsetY}px) scale(${initialScale})`, opacity: .9 },
    { transform: `translate(0, 0) scale(1) rotate(${angle}deg)`, opacity: 1 },
  ], { duration: 340, easing: "cubic-bezier(.22,.72,.24,1)", fill: "both" });
  closeButton.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
}

function closePreview() {
  if (!preview.open || closingPreview) return;
  closingPreview = true;
  if (!previewAnimation || reduceMotion.matches || previewAnimation.currentTime < 12) {
    preview.close();
    return;
  }

  previewAnimation.reverse();
  previewAnimation.finished.then(() => {
    if (preview.open) preview.close();
  }, () => {
    if (preview.open) preview.close();
  });
}

preview.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePreview();
});
closeButton.addEventListener("click", closePreview);
preview.addEventListener("click", (event) => {
  if (event.target === preview) closePreview();
});
preview.addEventListener("close", () => {
  document.documentElement.classList.remove("preview-open");
  if (previewAnimation) previewAnimation.cancel();
  previewAnimation = null;
  if (previewSource) {
    previewSource.classList.remove("is-previewed");
    previewSource.focus({ preventScroll: true });
  }
  previewSource = null;
  closingPreview = false;
});

document.querySelectorAll("[data-preview]").forEach((button) => {
  button.addEventListener("click", () => openPreview(button));
});

function resetArtwork(card) {
  for (const property of ["--pull-x", "--pull-y", "--tilt"]) {
    card.style.removeProperty(property);
  }
}

document.querySelectorAll(".commerce-card").forEach((card) => {
  card.addEventListener("pointermove", (event) => {
    if (!pointerHover.matches || reduceMotion.matches || event.pointerType !== "mouse") return;
    const bounds = card.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - .5;
    const y = (event.clientY - bounds.top) / bounds.height - .5;
    card.style.setProperty("--pull-x", x * 13 + "px");
    card.style.setProperty("--pull-y", y * 10 - 7 + "px");
    card.style.setProperty("--tilt", x * 5 + "deg");
  });
  card.addEventListener("pointerleave", () => resetArtwork(card));
});

const packages = document.querySelector(".package");
const packageCards = [...packages.querySelectorAll(".package-card")];
let packageRequest = 0;
packages.addEventListener("pointermove", (event) => {
  if (!pointerHover.matches || reduceMotion.matches || event.pointerType !== "mouse") return;
  cancelAnimationFrame(packageRequest);
  packageRequest = requestAnimationFrame(() => {
    packageCards.forEach((card) => {
      const bounds = card.getBoundingClientRect();
      const x = event.clientX - bounds.left - bounds.width / 2;
      const y = event.clientY - bounds.top - bounds.height / 2;
      const radius = Math.max(110, bounds.width * 1.14);
      const force = Math.pow(1 - clamp(Math.hypot(x, y) / radius, 0, 1), 1.25);
      card.style.setProperty("--pull-x", x / radius * force * 30 + "px");
      card.style.setProperty("--pull-y", y / radius * force * 27 + "px");
      card.style.setProperty("--tilt", x / radius * force * 9 + "deg");
    });
  });
});
packages.addEventListener("pointerleave", () => {
  cancelAnimationFrame(packageRequest);
  packageCards.forEach(resetArtwork);
});

const catalog = document.querySelector(".catalog-gallery");
const catalogViewport = catalog.querySelector(".catalog-viewport");
const catalogStatus = catalog.querySelector("[data-catalog-status]");
const slides = [...catalog.querySelectorAll("[data-catalog-slide]")];
let activeCatalog = 0;
let catalogAnimations = [];
let catalogTransition = 0;
let catalogTouch = null;

function showCatalog(step) {
  const outgoing = slides[activeCatalog];
  activeCatalog = modulo(activeCatalog + step, slides.length);
  const incoming = slides[activeCatalog];
  const change = ++catalogTransition;
  catalogAnimations.forEach((animation) => animation.cancel());
  catalogAnimations = [];
  slides.forEach((slide) => {
    slide.hidden = slide !== incoming;
    slide.setAttribute("aria-hidden", String(slide !== incoming));
  });
  catalogStatus.textContent = `Каталог ${activeCatalog + 1} из ${slides.length}`;
  if (reduceMotion.matches || !incoming.animate) return;

  outgoing.hidden = false;
  const options = { duration: 370, easing: "cubic-bezier(.24,.69,.27,1)", fill: "both" };
  catalogAnimations = [
    outgoing.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-step * 100}%)` }], options),
    incoming.animate([{ transform: `translateX(${step * 100}%)` }, { transform: "translateX(0)" }], options),
  ];
  Promise.allSettled(catalogAnimations.map((animation) => animation.finished)).then(() => {
    if (change !== catalogTransition) return;
    outgoing.hidden = true;
    catalogAnimations.forEach((animation) => animation.cancel());
    catalogAnimations = [];
  });
}

catalog.querySelectorAll("[data-catalog-step]").forEach((button) => {
  button.addEventListener("click", () => showCatalog(Number(button.dataset.catalogStep)));
});
catalog.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  showCatalog(event.key === "ArrowLeft" ? -1 : 1);
});
catalogViewport.addEventListener("touchstart", (event) => {
  if (event.touches.length === 1) catalogTouch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
catalogViewport.addEventListener("touchend", (event) => {
  if (!catalogTouch) return;
  const touch = event.changedTouches[0];
  const x = touch.clientX - catalogTouch.x;
  const y = touch.clientY - catalogTouch.y;
  catalogTouch = null;
  if (Math.abs(x) > 36 && Math.abs(x) > 1.15 * Math.abs(y)) showCatalog(x < 0 ? 1 : -1);
}, { passive: true });
catalogViewport.addEventListener("touchcancel", () => { catalogTouch = null; });

const collateral = document.querySelector(".collateral");
const stage = collateral.querySelector(".collateral-stage");
const stageCards = [...stage.querySelectorAll(".collateral-card")];
let galleryPosition = 1;
let mousePosition = null;
let drag = null;
let preventGalleryClickUntil = 0;
let stageFrame = 0;
let revealFrame = 0;

function arrangeGallery() {
  stageFrame = 0;
  const width = stage.clientWidth;
  if (!width) return;
  const half = stageCards.length / 2;
  stageCards.forEach((card, index) => {
    const relative = modulo(index - galleryPosition + half, stageCards.length) - half;
    const distance = Math.abs(relative);
    const x = width * (.194 * relative + .092 * Math.sin(relative * .98));
    const opacity = clamp((3.15 - distance) / 1.04, 0, 1);
    card.style.setProperty("--arc-x", x.toFixed(2) + "px");
    card.style.setProperty("--arc-yaw", clamp(-18 * relative, -54, 54) + "deg");
    card.style.setProperty("--arc-scale", (1 - Math.min(.60, .163 * distance)).toFixed(4));
    card.style.setProperty("--arc-opacity", opacity.toFixed(3));
    card.style.setProperty("--arc-layer", String(40 - Math.round(distance * 10)));
    card.style.visibility = opacity < .02 ? "hidden" : "visible";
    card.tabIndex = distance < 2.45 ? 0 : -1;
  });
  stage.dataset.arranged = "";
}

function moveGallery(amount) {
  const cardDistance = stage.clientWidth * .243;
  if (!cardDistance) return;
  galleryPosition = modulo(galleryPosition - amount / cardDistance, stageCards.length);
  if (!stageFrame) stageFrame = requestAnimationFrame(arrangeGallery);
}

function revealTitle() {
  revealFrame = 0;
  const viewport = window.innerHeight;
  const entrance = collateral.getBoundingClientRect().top;
  const progress = clamp((viewport * .91 - entrance) / Math.max(100, viewport * .27), 0, 1);
  collateral.style.setProperty("--collateral-hide", reduceMotion.matches ? 0 : (1 - progress).toFixed(3));
}

arrangeGallery();
revealTitle();
new ResizeObserver(arrangeGallery).observe(stage);
const requestReveal = () => {
  if (!revealFrame) revealFrame = requestAnimationFrame(revealTitle);
};
window.addEventListener("scroll", requestReveal, { passive: true });
window.addEventListener("resize", requestReveal);
reduceMotion.addEventListener("change", requestReveal);

stage.addEventListener("pointerenter", (event) => {
  if (event.pointerType === "mouse") mousePosition = event.clientX;
});
stage.addEventListener("pointerleave", () => { mousePosition = null; });
stage.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse") return;
  drag = { id: event.pointerId, startsAtX: event.clientX, startsAtY: event.clientY, lastX: event.clientX, active: false };
});
stage.addEventListener("pointermove", (event) => {
  if (event.pointerType === "mouse") {
    if (!reduceMotion.matches && mousePosition !== null) moveGallery(event.clientX - mousePosition);
    mousePosition = event.clientX;
    return;
  }
  if (!drag || event.pointerId !== drag.id) return;
  const x = event.clientX - drag.startsAtX;
  const y = event.clientY - drag.startsAtY;
  if (!drag.active && Math.abs(x) > 10 && Math.abs(x) > Math.abs(y)) {
    drag.active = true;
    stage.setPointerCapture(event.pointerId);
  }
  if (drag.active) {
    moveGallery(event.clientX - drag.lastX);
    drag.lastX = event.clientX;
  }
});
function stopGalleryDrag(event) {
  if (!drag || event.pointerId !== drag.id) return;
  if (drag.active) preventGalleryClickUntil = performance.now() + 320;
  drag = null;
}
stage.addEventListener("pointerup", stopGalleryDrag);
stage.addEventListener("pointercancel", stopGalleryDrag);
stage.addEventListener("click", (event) => {
  if (event.detail > 0 && performance.now() < preventGalleryClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);
stage.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const focused = stageCards.indexOf(document.activeElement);
  const current = focused < 0 ? Math.round(galleryPosition) : focused;
  galleryPosition = modulo(current + (event.key === "ArrowRight" ? 1 : -1), stageCards.length);
  arrangeGallery();
  stageCards[galleryPosition].focus({ preventScroll: true });
});

document.querySelectorAll(".retouch-card").forEach((tile) => {
  tile.addEventListener("click", (event) => {
    if (event.detail > 0 && pointerHover.matches && !["touch", "pen"].includes(event.pointerType)) return;
    tile.setAttribute("aria-pressed", String(tile.getAttribute("aria-pressed") !== "true"));
  });
});
