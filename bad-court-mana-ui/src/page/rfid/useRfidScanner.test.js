import { renderHook, act } from "@testing-library/react";
import { useRfidScanner } from "./useRfidScanner";

const dispatchKey = (key, options = {}, target = window) => {
    act(() => {
        target.dispatchEvent(
            new KeyboardEvent("keydown", {
                key,
                bubbles: true,
                cancelable: true,
                ...options,
            })
        );
    });
};

describe("useRfidScanner", () => {
    let now;

    beforeEach(() => {
        now = 1000;
        jest.spyOn(performance, "now").mockImplementation(() => now);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        document.body.innerHTML = "";
    });

    const scanFast = (uid, onScan, options) => {
        const { unmount } = renderHook(() => useRfidScanner(onScan, options));
        for (const ch of uid) {
            now += 10;
            dispatchKey(ch);
        }
        now += 10;
        dispatchKey("Enter");
        unmount();
    };

    test("calls onScan once for a fast UID sequence ending with Enter", () => {
        const onScan = jest.fn();
        scanFast("a1b2c3d4", onScan);
        expect(onScan).toHaveBeenCalledTimes(1);
        expect(onScan).toHaveBeenCalledWith("a1b2c3d4");
    });

    test("ignores slow human typing", () => {
        const onScan = jest.fn();
        const { unmount } = renderHook(() => useRfidScanner(onScan));
        for (const ch of "ABCD") {
            now += 250;
            dispatchKey(ch);
        }
        now += 250;
        dispatchKey("Enter");
        expect(onScan).not.toHaveBeenCalled();
        unmount();
    });

    test("ignores keys typed into form inputs", () => {
        const onScan = jest.fn();
        const input = document.createElement("input");
        document.body.appendChild(input);
        const { unmount } = renderHook(() => useRfidScanner(onScan));
        for (const ch of "ABCD") {
            now += 10;
            dispatchKey(ch, {}, input);
        }
        now += 10;
        dispatchKey("Enter", {}, input);
        expect(onScan).not.toHaveBeenCalled();
        unmount();
    });

    test("ignores scans when disabled", () => {
        const onScan = jest.fn();
        scanFast("A1B2C3", onScan, { enabled: false });
        expect(onScan).not.toHaveBeenCalled();
    });

    test("ignores UIDs shorter than minLength", () => {
        const onScan = jest.fn();
        scanFast("AB", onScan, { minLength: 4 });
        expect(onScan).not.toHaveBeenCalled();
    });

    test("ignores auto-repeat key events", () => {
        const onScan = jest.fn();
        const { unmount } = renderHook(() => useRfidScanner(onScan));
        now += 10;
        dispatchKey("A");
        now += 10;
        dispatchKey("A", { repeat: true });
        now += 10;
        dispatchKey("B");
        now += 10;
        dispatchKey("C");
        now += 10;
        dispatchKey("D");
        now += 10;
        dispatchKey("Enter");
        expect(onScan).toHaveBeenCalledWith("ABCD");
        unmount();
    });
});
