import { useEffect, useRef } from "react";

/**
 * Capture card UIDs typed by a USB HID (keyboard-wedge) RFID reader.
 *
 * The reader types the UID very fast and finishes with Enter. A sequence is
 * accepted only when every key arrives within `maxInterKeyMs` of the previous
 * one, so slow human typing never triggers a scan. Events coming from form
 * fields (input/textarea/select/contentEditable) are ignored so staff can keep
 * typing names, amounts, etc. normally.
 *
 * @param {Function} onScan - called with the trimmed UID string
 * @param {Object} options - { enabled, maxInterKeyMs, minLength }
 */
export function useRfidScanner(onScan, options = {}) {
    const { enabled = true, maxInterKeyMs = 80, minLength = 4 } = options;

    const bufferRef = useRef("");
    const lastKeyTimeRef = useRef(0);
    const onScanRef = useRef(onScan);

    useEffect(() => {
        onScanRef.current = onScan;
    }, [onScan]);

    useEffect(() => {
        if (!enabled) {
            bufferRef.current = "";
            lastKeyTimeRef.current = 0;
            return undefined;
        }

        const handleKeyDown = (e) => {
            const tag = e.target?.tagName?.toLowerCase();
            if (
                tag === "input" ||
                tag === "textarea" ||
                tag === "select" ||
                e.target?.isContentEditable
            ) {
                return;
            }
            if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab"].includes(e.key)) {
                return;
            }
            if (e.repeat) {
                return;
            }

            const now = performance.now();
            if (
                lastKeyTimeRef.current !== 0 &&
                now - lastKeyTimeRef.current > maxInterKeyMs
            ) {
                bufferRef.current = "";
            }
            lastKeyTimeRef.current = now;

            if (e.key === "Enter") {
                const uid = bufferRef.current.trim();
                bufferRef.current = "";
                lastKeyTimeRef.current = 0;
                if (uid.length >= minLength) {
                    e.preventDefault();
                    onScanRef.current?.(uid);
                }
                return;
            }

            if (e.key.length === 1) {
                bufferRef.current += e.key;
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [enabled, maxInterKeyMs, minLength]);
}
