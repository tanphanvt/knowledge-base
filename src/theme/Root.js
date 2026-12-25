import React, {useEffect} from 'react';
import {useLocation} from '@docusaurus/router';

const mermaidSelector = '.docusaurus-mermaid-container';

function scrollToHash(hash) {
  if (!hash) {
    return;
  }

  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    id = hash.slice(1);
  }

  const target = document.getElementById(id);
  if (target) {
    target.scrollIntoView({block: 'start'});
  }
}

/**
 * The browser scrolls to a hash before Mermaid renders its SVG.
 * Mermaid then changes the page height above the target.
 * Correct that initial scroll after Mermaid has updated the DOM.
 */
export default function Root({children}) {
  const {hash} = useLocation();

  useEffect(() => {
    if (!hash) {
      return undefined;
    }

    let frame = null;
    let observer = null;
    let stopped = false;

    const scroll = () => {
      frame = null;
      if (!stopped) {
        scrollToHash(hash);
      }
    };

    const scheduleScroll = () => {
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
      frame = requestAnimationFrame(scroll);
    };

    // Correct the native anchor scroll after React has mounted.
    scheduleScroll();

    observer = new MutationObserver((mutations) => {
      const mermaidChanged = mutations.some((mutation) => {
        const target = mutation.target;
        if (
          target instanceof Element &&
          target.closest(mermaidSelector)
        ) {
          return true;
        }

        return Array.from(mutation.addedNodes).some(
          (node) =>
            node.nodeType === 1 &&
            (node.matches(mermaidSelector) ||
              node.querySelector(mermaidSelector)),
        );
      });

      if (mermaidChanged) {
        scheduleScroll();
      }
    });

    observer.observe(document.body, {childList: true, subtree: true});

    // Do not keep correcting the scroll long after navigation.
    const timeout = setTimeout(() => observer.disconnect(), 10000);

    return () => {
      stopped = true;
      observer.disconnect();
      clearTimeout(timeout);
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
    };
  }, [hash]);

  return children;
}