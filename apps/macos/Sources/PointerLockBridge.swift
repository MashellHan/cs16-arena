import Foundation

enum PointerLockBridgeScript {
    static let source = """
    (() => {
      if (window.__cs16NativeBridgeInstalled) return;
      window.__cs16NativeBridgeInstalled = true;

      const postNative = (payload) => {
        try {
          window.webkit?.messageHandlers?.cs16Native?.postMessage(payload);
        } catch (_) {}
      };

      // Forward JS logs & uncaught errors to native macOS host for diagnostics
      try {
        const formatArgs = (args) =>
          Array.from(args)
            .map((a) => {
              if (a instanceof Error) return a.stack || a.message || String(a);
              if (typeof a === 'object' && a !== null) {
                try { return JSON.stringify(a); } catch (_) { return String(a); }
              }
              return String(a);
            })
            .join(' ');

        for (const lvl of ['warn', 'error']) {
          const orig = console[lvl];
          console[lvl] = function(...args) {
            postNative({ type: 'console', level: lvl, text: formatArgs(args).slice(0, 1200) });
            return orig.apply(this, args);
          };
        }

        window.addEventListener('error', (ev) => {
          const msg = ev.error ? (ev.error.stack || ev.error.message) : `${ev.message} (${ev.filename}:${ev.lineno})`;
          postNative({ type: 'console', level: 'error', text: `[window.error] ${msg}` });
        });

        window.addEventListener('unhandledrejection', (ev) => {
          const r = ev.reason;
          const msg = r instanceof Error ? (r.stack || r.message) : String(r);
          postNative({ type: 'console', level: 'error', text: `[unhandledrejection] ${msg}` });
        });
      } catch (_) {}

      const proto = Document.prototype;
      const origLockedDesc = Object.getOwnPropertyDescriptor(proto, 'pointerLockElement');
      const origExit = proto.exitPointerLock;
      const origRequest = Element.prototype.requestPointerLock;

      let nativeLockedElement = null;

      function getEffectivePointerLockElement() {
        const realEl = origLockedDesc && origLockedDesc.get ? origLockedDesc.get.call(document) : null;
        return realEl || nativeLockedElement;
      }

      try {
        Object.defineProperty(document, 'pointerLockElement', {
          configurable: true,
          get() {
            return getEffectivePointerLockElement();
          }
        });
      } catch (_) {}

      function getTargetCanvas() {
        return (
          document.getElementById('canvas') ||
          document.getElementById('game-canvas') ||
          document.body ||
          document.documentElement
        );
      }

      function dispatchPointerLockChange() {
        document.dispatchEvent(new Event('pointerlockchange'));
      }

      window.__cs16SetNativePointerLock = (locked) => {
        const target = getTargetCanvas();
        const nextEl = locked ? target : null;
        if (nativeLockedElement !== nextEl) {
          nativeLockedElement = nextEl;
          dispatchPointerLockChange();
        }
      };

      window.__cs16InjectMouseDelta = (dx, dy) => {
        const el =
          getEffectivePointerLockElement() ||
          document.getElementById('canvas') ||
          document.getElementById('game-canvas') ||
          window;
        try {
          const ev = new MouseEvent('mousemove', {
            bubbles: true,
            cancelable: false,
            view: window,
            movementX: dx,
            movementY: dy,
            clientX: Math.floor(window.innerWidth / 2),
            clientY: Math.floor(window.innerHeight / 2)
          });
          // Ensure movementX/Y are exact even if WebKit clamps MouseEvent init fields
          try {
            Object.defineProperty(ev, 'movementX', { value: dx });
            Object.defineProperty(ev, 'movementY', { value: dy });
          } catch (_) {}
          el.dispatchEvent(ev);
        } catch (_) {}
      };

      window.__cs16DispatchKeyEvent = (type, code, key, keyCode, shiftKey, ctrlKey, altKey, metaKey) => {
        try {
          const ev = new KeyboardEvent(type, {
            bubbles: true,
            cancelable: true,
            code,
            key,
            keyCode,
            which: keyCode,
            shiftKey: !!shiftKey,
            ctrlKey: !!ctrlKey,
            altKey: !!altKey,
            metaKey: !!metaKey
          });
          window.dispatchEvent(ev);
        } catch (_) {}
      };

      Element.prototype.requestPointerLock = function(...args) {
        const target = this;
        let nativePromise;
        if (typeof origRequest === 'function') {
          try {
            nativePromise = origRequest.apply(target, args);
          } catch (_) {}
        }

        // Always inform native host so it can activate fallback lock if WebKit declines or lacks movementX/Y
        postNative({ type: 'requestPointerLock' });

        if (nativePromise && typeof nativePromise.then === 'function') {
          return nativePromise.catch(() => {
            nativeLockedElement = target;
            dispatchPointerLockChange();
          });
        }
        return Promise.resolve();
      };

      Document.prototype.exitPointerLock = function(...args) {
        if (typeof origExit === 'function') {
          try {
            origExit.apply(this, args);
          } catch (_) {}
        }
        const wasLocked = !!nativeLockedElement;
        nativeLockedElement = null;
        postNative({ type: 'exitPointerLock' });
        if (wasLocked) {
          dispatchPointerLockChange();
        }
      };

      // Unlock Web Audio on first user interaction or page load when allowed
      const tryResumeAudio = () => {
        if (window.__cs16AudioUnlocked) return;
        window.__cs16AudioUnlocked = true;
        postNative({ type: 'ready' });
      };
      window.addEventListener('pointerdown', tryResumeAudio, { passive: true });
      window.addEventListener('keydown', tryResumeAudio, { passive: true });
      if (document.readyState === 'complete' || document.readyState === 'interactive') {
        postNative({ type: 'ready' });
      } else {
        window.addEventListener('DOMContentLoaded', () => postNative({ type: 'ready' }), { once: true });
      }
    })();
    """
}
