"use client";

import {useLayoutEffect, useRef, useState, type CSSProperties} from "react";

const storageKey = "christmas-tv-screen-size";
export const minScreenSize = 70;
export const maxScreenSize = 150;
export const autoSize = 100;

function savedSize() {
  try {
    const value = Number(localStorage.getItem(storageKey));
    if (Number.isInteger(value) && value >= minScreenSize && value <= maxScreenSize) return value;
  } catch {
    // Private browsing may disable storage.
  }
  return autoSize;
}

export function useScreenFit(connectedToGame: boolean, survey: boolean) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState(savedSize);

  // Measure layout before zoom, so resizing never feeds back into the next fit.
  // Survey rounds already include safe margins. Other scenes use the middle
  // 90% of the screen and can grow beyond their native size on large TVs.
  useLayoutEffect(() => {
    const frame = viewportRef.current;
    const board = stageRef.current;
    if (!connectedToGame || !frame || !board) return;
    let widthBefore = frame.clientWidth, heightBefore = frame.clientHeight;
    const measure = () => {
      // A break may reuse the last content height only at the same viewport size.
      if (frame.clientWidth !== widthBefore || frame.clientHeight !== heightBefore) {
        frame.style.removeProperty("--stage-height");
        frame.style.removeProperty("--panel-height");
        widthBefore = frame.clientWidth;
        heightBefore = frame.clientHeight;
      }
      const width = Math.max(board.offsetWidth, board.scrollWidth);
      const height = Math.max(board.offsetHeight, board.scrollHeight);
      if (!width || !height || !frame.clientWidth || !frame.clientHeight) return;
      const fit = Math.min(frame.clientWidth / width, frame.clientHeight / height);
      frame.style.setProperty("--tv-fit", String(survey ? Math.min(1, fit) : fit * .9));
      frame.style.setProperty("--stage-height", getComputedStyle(board).height);
      // In portrait the answer rows, rather than the viewport, size the light rails.
      if (survey && !board.hasAttribute("data-break") && frame.clientWidth <= frame.clientHeight) {
        const panel = board.querySelector(".lit-board");
        if (panel) frame.style.setProperty("--panel-height", getComputedStyle(panel).height);
      }
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(frame);
    observer?.observe(board);
    window.addEventListener("resize", measure);
    document.addEventListener("fullscreenchange", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("fullscreenchange", measure);
    };
  }, [connectedToGame, survey]);

  function changeSize(value: number) {
    setSize(value);
    try {
      if (value === autoSize) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, String(value));
    } catch {
      // Keep the adjustment for this session even without storage.
    }
  }

  const viewportStyle = {"--tv-zoom": size / 100} as CSSProperties;
  return {viewportRef, stageRef, size, changeSize, viewportStyle};
}
