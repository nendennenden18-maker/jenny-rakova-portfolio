"use strict";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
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
const portfolio = document.querySelector(".portfolio");
const nativeDialog = typeof preview.showModal === "function";
let previewSource = null;
let previewRatio = 1;
let previewAnimation = null;
let closingPreview = false;

if (!nativeDialog) {
  preview.classList.add("preview-fallback");
  preview.setAttribute("role", "dialog");
  preview.setAttribute("aria-modal", "true");
}

function sizePreview() {
  const kind = previewSource.dataset.preview;
  const startingWidth = previewSource.getBoundingClientRect().width;
  const multiplier = { commerce: 1.4, package: 2, collateral: 1.6 }[kind];
  const width = Math.min(
    preview.clientWidth * .82,
    preview.clientHeight * .78 * previewRatio,
    Math.max(startingWidth * multiplier, kind === "collateral" ? 420 : 220),
  );
  previewContent.style.width = width + "px";
  previewContent.style.height = width / previewRatio + "px";
}

function openPreview(button) {
  if (previewSource) return;
  const image = button.querySelector("img");
  if (!image) return;

  const from = button.getBoundingClientRect();
  const ratio = (image.naturalWidth || Number(image.width)) / (image.naturalHeight || Number(image.height));
  if (!Number.isFinite(ratio) || ratio <= 0 || from.width === 0) return;

  previewSource = button;
  previewRatio = ratio;
  closingPreview = false;
  previewLabel.textContent = button.getAttribute("aria-label");
  previewImage.src = image.currentSrc || image.src;
  previewImage.alt = button.getAttribute("aria-label");
  document.documentElement.classList.add("preview-open");
  if (nativeDialog) {
    preview.showModal();
  } else {
    preview.setAttribute("open", "");
    portfolio.setAttribute("inert", "");
    closeButton.focus({ preventScroll: true });
    portfolio.setAttribute("aria-hidden", "true");
  }
  sizePreview();
  button.classList.add("is-previewed");

  if (reduceMotion.matches || !previewImage.animate) return;

  const to = previewContent.getBoundingClientRect();
  const offsetX = from.left + from.width / 2 - to.left - to.width / 2;
  const offsetY = from.top + from.height / 2 - to.top - to.height / 2;
  const initialScale = Math.min(from.width / to.width, from.height / to.height);
  const angle = Number(button.dataset.straighten || 0);
  previewAnimation = previewImage.animate([
    { transform: `translate(${offsetX}px, ${offsetY}px) scale(${initialScale})`, opacity: .9 },
    { transform: `translate(0, 0) scale(1) rotate(${angle}deg)`, opacity: 1 },
  ], { duration: 340, easing: "cubic-bezier(.22,.72,.24,1)", fill: "both" });
  closeButton.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
}

function hidePreview() {
  if (nativeDialog) {
    preview.close();
  } else {
    preview.removeAttribute("open");
    portfolio.removeAttribute("inert");
    portfolio.removeAttribute("aria-hidden");
    finishPreview();
  }
}

function closePreview() {
  if (!previewSource || closingPreview) return;
  closingPreview = true;
  if (!previewAnimation || reduceMotion.matches || previewAnimation.currentTime < 12) {
    hidePreview();
    return;
  }

  previewAnimation.reverse();
  previewAnimation.finished.then(hidePreview, hidePreview);
}

preview.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePreview();
});
closeButton.addEventListener("click", closePreview);
preview.addEventListener("click", (event) => {
  if (event.target === preview) closePreview();
});
preview.addEventListener("keydown", (event) => {
  if (nativeDialog) return;
  if (event.key === "Escape") closePreview();
  if (event.key === "Tab") {
    event.preventDefault();
    closeButton.focus();
  }
});

function finishPreview() {
  document.documentElement.classList.remove("preview-open");
  if (previewAnimation) previewAnimation.cancel();
  previewAnimation = null;
  if (previewSource) {
    previewSource.classList.remove("is-previewed");
    previewSource.focus({ preventScroll: true });
  }
  previewSource = null;
  closingPreview = false;
}

preview.addEventListener("close", finishPreview);

function resizePreview() {
  if (!previewSource || closingPreview) return;
  if (previewAnimation) {
    previewAnimation.cancel();
    previewAnimation = null;
  }
  sizePreview();
}

window.addEventListener("resize", resizePreview);
window.visualViewport?.addEventListener("resize", () => {
  if (window.visualViewport.scale === 1) resizePreview();
});

document.querySelectorAll("[data-preview]").forEach((button) => {
  button.addEventListener("click", () => openPreview(button));
});

function resetArtwork(card) {
  for (const property of ["--pull-x", "--pull-y", "--tilt"]) {
    card.style.removeProperty(property);
  }
}

document.querySelectorAll(".commerce-card, .package-card, .retouch-card").forEach((card) => {
  card.addEventListener("pointerenter", (event) => {
    card.classList.toggle("is-pointer-hovered", event.pointerType === "mouse");
  });
  card.addEventListener("pointerdown", (event) => {
    card.dataset.pointer = event.pointerType;
    if (event.pointerType !== "mouse") card.classList.remove("is-pointer-hovered");
  });
  card.addEventListener("pointerleave", () => card.classList.remove("is-pointer-hovered"));
  card.addEventListener("pointercancel", () => card.classList.remove("is-pointer-hovered"));
});

document.querySelectorAll(".commerce-card").forEach((card) => {
  card.addEventListener("pointermove", (event) => {
    if (reduceMotion.matches || event.pointerType !== "mouse") return;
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
  if (reduceMotion.matches || event.pointerType !== "mouse") return;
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

function bindSlides({ name, label, gallery, viewport, slides, media }) {
  const status = gallery.querySelector(`[data-${name}-status]`);
  const stepAttribute = `data-${name}-step`;
  let current = 0;
  let animations = [];

  const enabled = () => !media || media.matches;
  function stopAnimation() {
    animations.forEach((animation) => animation.cancel());
    animations = [];
  }

  function syncVisibility() {
    const singleSlide = enabled();
    gallery.classList.toggle("is-carousel", singleSlide);
    slides.forEach((slide, index) => {
      slide.hidden = singleSlide && index !== current;
      if (singleSlide) slide.setAttribute("aria-hidden", String(slide.hidden));
      else slide.removeAttribute("aria-hidden");
    });
    status.textContent = singleSlide ? `${label} ${current + 1} из ${slides.length}` : "";
  }

  function select(step) {
    if (!enabled()) return;
    const outgoing = slides[current];
    const restoreFocus = outgoing === document.activeElement;
    current = modulo(current + step, slides.length);
    const incoming = slides[current];
    stopAnimation();
    syncVisibility();
    if (restoreFocus) incoming.focus({ preventScroll: true });
    if (reduceMotion.matches || !incoming.animate) return;

    outgoing.hidden = false;
    const distance = viewport.clientWidth;
    const options = { duration: 330, easing: "cubic-bezier(.24,.69,.27,1)", fill: "both" };
    const running = [
      outgoing.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-step * distance}px)` }], options),
      incoming.animate([{ transform: `translateX(${step * distance}px)` }, { transform: "translateX(0)" }], options),
    ];
    animations = running;
    Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
      if (animations !== running) return;
      outgoing.hidden = true;
      stopAnimation();
    });
  }

  gallery.querySelectorAll(`[${stepAttribute}]`).forEach((button) => {
    button.addEventListener("click", () => select(Number(button.getAttribute(stepAttribute))));
  });
  gallery.addEventListener("keydown", (event) => {
    if (!enabled() || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    select(event.key === "ArrowLeft" ? -1 : 1);
  });
  if (media) {
    const resize = () => {
      stopAnimation();
      syncVisibility();
    };
    if (media.addEventListener) media.addEventListener("change", resize);
    else media.addListener(resize);
  }
  syncVisibility();
  return select;
}

const commerceGallery = document.querySelector(".commerce-gallery");
bindSlides({
  name: "commerce",
  label: "Карточка",
  gallery: commerceGallery,
  viewport: commerceGallery.querySelector(".commerce-cards"),
  slides: [...commerceGallery.querySelectorAll(".commerce-card")],
  media: window.matchMedia("(max-width: 599px), (max-width: 1023px) and (max-height: 540px) and (orientation: landscape)"),
});

const catalog = document.querySelector(".catalog-gallery");
const catalogViewport = catalog.querySelector(".catalog-viewport");
const catalogSlides = [...catalog.querySelectorAll("[data-catalog-slide]")];
const showCatalog = bindSlides({
  name: "catalog",
  label: "Каталог",
  gallery: catalog,
  viewport: catalogViewport,
  slides: catalogSlides,
});
let catalogTouch = null;

if (window.IntersectionObserver) {
  const prefetchCatalogs = new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    catalogSlides.forEach((slide) => { slide.loading = "eager"; });
    observer.disconnect();
  }, { rootMargin: "240px" });
  prefetchCatalogs.observe(catalog);
}

catalogViewport.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.pointerType === "mouse") return;
  catalogTouch = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
catalogViewport.addEventListener("pointerup", (event) => {
  if (catalogTouch?.id !== event.pointerId) return;
  const x = event.clientX - catalogTouch.x;
  const y = event.clientY - catalogTouch.y;
  catalogTouch = null;
  if (Math.abs(x) >= 32 && Math.abs(x) > 1.25 * Math.abs(y)) showCatalog(x < 0 ? 1 : -1);
});
catalogViewport.addEventListener("pointercancel", (event) => {
  if (catalogTouch?.id === event.pointerId) catalogTouch = null;
});

const collateral = document.querySelector(".collateral");
const collateralGallery = collateral.querySelector(".collateral-gallery");
const stage = collateralGallery.querySelector(".collateral-stage");
const stageCards = [...stage.querySelectorAll(".collateral-card")];
const collateralStatus = collateralGallery.querySelector("[data-collateral-status]");
const arc = { width: 0, cardWidth: 0, spacing: 0, curve: 0, fade: 0 };
let galleryPosition = 1;
let galleryMotion = null;
let revealFrame = 0;

function galleryPose(index, position) {
  const half = stageCards.length / 2;
  const relative = modulo(index - position + half, stageCards.length) - half;
  const distance = Math.abs(relative);
  const x = arc.width * (arc.spacing * relative + arc.curve * Math.sin(relative * .98));
  const scale = 1 - Math.min(.60, .163 * distance);
  const yaw = clamp(-18 * relative, -54, 54);
  const inFrame = Math.abs(x) < arc.width * .54 + arc.cardWidth * scale * .56;
  const opacity = inFrame ? clamp((arc.fade - distance) / 1.04, 0, 1) : 0;
  return {
    relative,
    transform: `translate3d(calc(${x.toFixed(2)}px - 50%), -50%, 0) rotateY(${yaw.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
    opacity,
    layer: 40 - Math.round(distance * 10),
    focusable: opacity > .4 && Math.abs(x) <= arc.width * .49,
  };
}

function arrangeGallery() {
  if (!arc.width) return;
  stageCards.forEach((card, index) => {
    const pose = galleryPose(index, galleryPosition);
    card.style.transform = pose.transform;
    card.style.opacity = String(pose.opacity);
    card.style.zIndex = String(pose.layer);
    card.style.visibility = pose.opacity > 0 ? "visible" : "hidden";
    card.tabIndex = pose.focusable ? 0 : -1;
  });
  stage.dataset.arranged = "";
}

function measureGallery() {
  const style = getComputedStyle(stage);
  const geometry = {
    width: stage.clientWidth,
    cardWidth: stageCards[0].offsetWidth,
    spacing: Number(style.getPropertyValue("--arc-spacing")),
    curve: Number(style.getPropertyValue("--arc-curve")),
    fade: Number(style.getPropertyValue("--arc-fade")),
  };
  if (Object.keys(geometry).every((key) => geometry[key] === arc[key])) return;
  Object.assign(arc, geometry);
  if (galleryMotion) centerGallery(galleryMotion.target);
  else arrangeGallery();
}

function settleGallery(target, focusCard) {
  const index = modulo(target, stageCards.length);
  galleryPosition = index;
  arrangeGallery();
  collateralStatus.textContent = `${index + 1} из ${stageCards.length} · ${stageCards[index].getAttribute("aria-label")}`;
  if (focusCard) stageCards[index].focus({ preventScroll: true });
}

function centerGallery(target, focusCard = false) {
  const previous = galleryMotion;
  if (previous) {
    const progress = previous.animations[0].effect.getComputedTiming().progress ?? 0;
    galleryPosition = previous.origin + (previous.target - previous.origin) * progress;
    galleryMotion = null;
    previous.animations.forEach((animation) => animation.cancel());
  }

  const origin = galleryPosition;
  const direction = Math.sign(target - origin);
  target -= direction * stageCards.length * Math.floor(Math.abs(target - origin) / stageCards.length);
  const distance = Math.abs(target - origin);
  if (!arc.width || focusCard || reduceMotion.matches || !stageCards[0].animate || distance < .01) {
    settleGallery(target, focusCard);
    return;
  }

  const continued = previous && direction === Math.sign(previous.target - previous.origin);
  const timing = {
    duration: clamp(490 * Math.sqrt(distance), 230, 760),
    easing: continued ? "cubic-bezier(.22,.61,.36,1)" : "cubic-bezier(.4,0,.2,1)",
    fill: "both",
  };
  const steps = Math.max(8, Math.ceil(distance * 12));
  const samples = Array.from({ length: steps + 1 }, (_, i) => origin + (target - origin) * i / steps);
  const animations = [];
  stageCards.forEach((card, index) => {
    const poses = samples.map((position) => galleryPose(index, position));
    const visible = poses.some((pose) => pose.opacity > 0);
    card.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;
    card.style.zIndex = String(Math.max(...poses.map((pose) => pose.layer)));
    const frames = poses.map((pose, i) => {
      const next = poses[i + 1];
      // Cards wrap to the opposite edge while fully transparent.
      const wraps = next && Math.abs(next.relative - pose.relative) > stageCards.length / 2;
      return { transform: pose.transform, opacity: pose.opacity, easing: wraps ? "steps(1, end)" : "linear" };
    });
    animations.push(card.animate(frames, timing));
  });

  const motion = { origin, target, animations };
  galleryMotion = motion;
  Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (galleryMotion !== motion) return;
    galleryMotion = null;
    settleGallery(target, false);
    animations.forEach((animation) => animation.cancel());
  });
}

function revealTitle() {
  revealFrame = 0;
  const viewport = window.innerHeight;
  const entrance = collateral.getBoundingClientRect().top;
  const progress = clamp((viewport * .91 - entrance) / Math.max(100, viewport * .27), 0, 1);
  collateral.style.setProperty("--collateral-hide", reduceMotion.matches ? 0 : (1 - progress).toFixed(3));
}

const requestReveal = () => {
  if (!revealFrame) revealFrame = requestAnimationFrame(revealTitle);
};

measureGallery();
revealTitle();
if (window.ResizeObserver) new ResizeObserver(measureGallery).observe(stage);
window.addEventListener("scroll", requestReveal, { passive: true });
window.addEventListener("resize", () => {
  measureGallery();
  requestReveal();
});
function updateMotionPreference() {
  if (reduceMotion.matches && galleryMotion) centerGallery(galleryMotion.target);
  requestReveal();
}
if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", updateMotionPreference);
else reduceMotion.addListener(updateMotionPreference);

if (window.IntersectionObserver) {
  const preloadGallery = new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    stage.querySelectorAll("img").forEach((image) => { image.loading = "eager"; });
    observer.disconnect();
  }, { rootMargin: "480px" });
  preloadGallery.observe(collateralGallery);
}

collateralGallery.querySelectorAll("[data-collateral-step]").forEach((button) => {
  button.addEventListener("click", () => {
    const current = galleryMotion?.target ?? Math.round(galleryPosition);
    centerGallery(current + Number(button.dataset.collateralStep));
  });
});

collateralGallery.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const focused = stageCards.indexOf(document.activeElement);
  const current = focused < 0 ? galleryMotion?.target ?? Math.round(galleryPosition) : focused;
  centerGallery(current + (event.key === "ArrowRight" ? 1 : -1), focused >= 0);
});

document.querySelectorAll(".retouch-card").forEach((tile) => {
  tile.addEventListener("click", (event) => {
    const pointer = tile.dataset.pointer || event.pointerType;
    if (event.detail > 0 && pointer === "mouse") return;
    tile.setAttribute("aria-pressed", String(tile.getAttribute("aria-pressed") !== "true"));
  });
});
