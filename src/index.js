; (function () {
    const devMode = location.hostname.includes("127.0.0.1");

    if (!devMode && !location.hostname.includes("youtube")) return;

    const DOMState = {
        0: "loading",
        1: "interactive",
        2: "complete",
        loading: 0,
        interactive: 1,
        complete: 2
    };

    const cssVars = {
        bgColor: "--bg-color",
        paddingBlock: "--padding-block",
        paddingInline: "--padding-inline",
        translateX: "--translate-x",
    };

    const DOMSelectors = {
        VideoPlayer: "video",
        ConfirmButton: 'button[aria-label="Yes"]',
        VideoPlayButton: "button.ytp-play-button",
        VideoPlayerWrapper: ".html5-video-player",
    }

    const DOMActions = {
        string: (selector) => document.activeElement.matches(selector),
        object: (obj) => Object.is(document.activeElement, obj)
    }

    const ScriptActions = {
        0: stop,
        1: start,
    };

    let component;
    let dragHandle;
    let statusText;

    let switchButton;

    let dragging = false;
    let dragOffsetTop = 0;
    let dragOffsetLeft = 0;

    let dragHandleBounds;

    let observer;
    let videoElement;

    let userPaused = false;
    let spaceKeyPressed = false;

    if (DOMState[document.readyState] === DOMState.complete) {
        init();
    } else {
        window.addEventListener("load", init, { once: true });
    }

    function init() {
        ({ dragHandle, statusText, switchButton } = createUI(document.body));

        if (switchButton?.control) {
            switchButton.control.addEventListener("focus", onFocus);
            switchButton.control.addEventListener("blur", onBlur);
            switchButton.control.addEventListener("change", onSwitchButtonClick);

            setStatus(true);
        }

        dragHandle?.addEventListener("mousedown", onDragStart);
    }

    function createUI(parent) {
        component = document.createElement("div");

        Object.assign(component.style, {
            boxSizing: "border-box",
            position: "fixed",
            right: "20px",
            bottom: "10px",

            minWidth: "156px",

            display: "flex",
            alignItems: "center",
            padding: "0 6px 0 0 !important",

            backgroundColor: "rgba(0, 0, 0, 0.6)",
            color: "#ffffff",
            fontFamily: "Arial, sans-serif",
            fontSize: "12px",

            zIndex: 9999,
            border: "1px solid rgba(255, 255, 255, 0.5)",
            borderRadius: "25px 34px 34px 25px / 18px 34px 34px 18px",

            webkitUserSelect: "none",
            userSelect: "none",

            overflow: "visible",
            transform: "translate3d(0, 0, 0)",
        });

        const dragHandle = document.createElement("span");
        dragHandle.classList.add("status-drag");
        dragHandle.title = "Drag auto-confirm status UI";

        Object.assign(dragHandle.style, {
            display: "inline-block",
            width: "7px",
            height: "30px",
            marginRight: "5px",
            backgroundColor: "#818a93",
            borderRadius: "25px 0 0 25px / 18px 0 0 18px",
            cursor: "grab",
        });

        const statusText = document.createElement("span");
        statusText.classList.add("status-text");
        statusText.textContent = "Last: --:--";

        Object.assign(statusText.style, {
            minWidth: "60px",
            marginRight: "5px",
        });

        const switchButton = document.createElement("label");
        switchButton.classList.add("status-switch");
        switchButton.title = "Toggle auto-confirm";
        switchButton.ariaLabel = "Toggle auto-confirm";

        switchButton.style.setProperty(cssVars.bgColor, "#800000");
        switchButton.style.setProperty(cssVars.paddingBlock, "2px");
        switchButton.style.setProperty(cssVars.paddingInline, "2px");
        switchButton.style.setProperty(cssVars.translateX, 0);

        Object.assign(switchButton.style, {
            position: "relative",
            display: "inline-block",
            width: "34px",
            aspectRatio: "2 / 1",
            marginInline: "auto 5px",
            cursor: "pointer",
            backgroundColor: "var(--bg-color)",
            webkitTransition: "0.4s",
            transition: "0.4s",
            borderRadius: "34px",
        });

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = "autoConfirm";

        Object.assign(checkbox.style, {
            opacity: 0,
            width: 0,
            height: 0,
        });

        const thumb = document.createElement("span");
        thumb.classList.add("status-switch-thumb");

        Object.assign(thumb.style, {
            width: `calc(50% - var(${cssVars.paddingInline}) * 2)`,
            aspectRatio: 1,
            position: "absolute",
            top: `var(${cssVars.paddingBlock})`,
            left: `var(${cssVars.paddingInline})`,
            backgroundColor: "#ffffff",
            webkitTransition: "0.4s",
            transition: "0.4s",
            borderRadius: "50%",

            webkitTransform: `translateX(var(${cssVars.translateX}))`,
            msTtransform: `translateX(var(${cssVars.translateX}))`,
            transform: `translateX(var(${cssVars.translateX}))`,
        });

        switchButton.append(checkbox, thumb);

        component.append(dragHandle, statusText, switchButton);

        parent.append(component);

        return {
            dragHandle,
            statusText,
            switchButton
        };
    }

    function onFocus() {
        switchButton.style.setProperty("box-shadow", "0 0 1px #2196F3");
    };

    function onBlur() {
        switchButton.style.removeProperty("box-shadow");
    };

    function onStatusChange(checked) {
        if (!checked) {
            switchButton.style.setProperty(cssVars.bgColor, "#800000");
            switchButton.style.setProperty(cssVars.translateX, 0);
            return;
        }

        switchButton.style.setProperty(cssVars.bgColor, "#008000");
        switchButton.style.setProperty(cssVars.translateX, `calc(100% + var(${cssVars.paddingInline}) * 2)`);
    };

    function setStatus(status = false) {
        if (!switchButton?.control) return;

        switchButton.control.checked = status;
        switchButton.control.dispatchEvent(new CustomEvent("change", {
            bubbles: true,
            cancelable: true,
            composed: true
        }));
    }

    function onDragStart(e) {
        if (dragging) return;

        dragging = true;
        dragHandleBounds = dragHandle.getBoundingClientRect();
        dragOffsetTop = e.clientY - dragHandleBounds.top;
        dragOffsetLeft = e.clientX - dragHandleBounds.left;
        dragHandle.style.cursor = "grabbing";

        document.addEventListener("mouseup", onDragEnd);
        document.addEventListener("mousemove", onDragMove);
    }

    function onDragMove(e) {
        if (!dragging) return;

        let top = e.clientY - dragOffsetTop;
        let left = e.clientX - dragOffsetLeft;

        const maxTop = window.innerHeight - component.clientHeight;
        const maxLeft = window.innerWidth - component.clientWidth;

        if (top < 0) top = 0;
        if (top > maxTop) top = maxTop;

        if (left < 0) left = 0;
        if (left > maxLeft) left = maxLeft;

        component.style.top = top + "px";
        component.style.left = left + "px";
        component.style.bottom = "auto";
        component.style.right = "auto";
    }

    function onDragEnd() {
        if (!dragging) return;

        dragging = false;
        dragHandle.style.cursor = "grab";

        document.removeEventListener("mouseup", onDragEnd);
        document.removeEventListener("mousemove", onDragMove);
    }

    function onSwitchButtonClick(ev) {
        const { checked = false } = ev?.target ?? {};
        const actionId = Number(checked);

        onStatusChange(checked);

        ScriptActions[actionId]?.();
    }

    function startObserver() {
        observer?.disconnect();
        observer = new MutationObserver(updatedDOMRefs);

        observer.observe(document.body, { childList: true, subtree: true });
    }

    function stopObserver() {
        observer?.disconnect();
        updateStatusText(null, true);
    }

    function updateStatusText(timestamp = Date.now(), reset = false) {
        const date = new Date(timestamp);
        const hours = reset ? "--" : `${date.getHours()}`.padStart(2, "0");
        const minutes = reset ? "--" : `${date.getMinutes()}`.padStart(2, "0");
        const regex = /(?<!\d)(?:--|[01]\d|2[0-3]):(?:--|[0-5]\d)(?!\d)/;

        statusText.textContent = statusText.textContent
            .replace(regex, `${hours}:${minutes}`);
    }

    function destroy() {
        observer?.disconnect();
        removeVideoEventListeners();

        dragHandle?.removeEventListener("mousedown", onDragStart);
        document.removeEventListener("mouseup", onDragEnd);
        document.removeEventListener("mousemove", onDragMove);

        switchButton?.control.removeEventListener("focus", onFocus);
        switchButton?.control.removeEventListener("blur", onBlur);
        switchButton?.control.removeEventListener("change", onSwitchButtonClick);

        component?.remove();
    }

    async function start() {
        try {
            userPaused = false;
            videoElement = document.querySelector(DOMSelectors.VideoPlayer);
    
            if (videoElement?.paused) {
                const confirmButton = await findElement(DOMSelectors.ConfirmButton);

                if (confirmButton) {
                    confirmButton?.click();
                    await videoElement?.play();
                }
            }
    
            attachVideoEventListeners();
            startObserver();
        } catch (err) {
            console.warn(err);
        }
    }

    function stop() {
        removeVideoEventListeners();
        stopObserver();
    }

    function updatedDOMRefs() {
        const video = document.querySelector(DOMSelectors.VideoPlayer);

        if (video ===  videoElement) return;

        removeVideoEventListeners();

        videoElement = video;

        attachVideoEventListeners();
    }

    function removeVideoEventListeners() {
        videoElement?.removeEventListener("play", playHandler);
        videoElement?.removeEventListener("pause", pauseHandler);
        window.removeEventListener("keyup", onKeyPress);
    }

    function attachVideoEventListeners() {
        window.addEventListener("keyup", onKeyPress);
        videoElement?.addEventListener("pause", pauseHandler);
        videoElement?.addEventListener("play", playHandler);
    }

    function onKeyPress(ev) {
        if (ev.code === "Space" || ev.key === " ") {
            spaceKeyPressed = true;
        }
    }

    function pauseHandler() {
        if (!videoElement) return;
        
        userPaused = [
            DOMSelectors.VideoPlayerWrapper, 
            DOMSelectors.VideoPlayButton, 
            videoElement, 
            videoElement.parentElement
        ].some((entity) => DOMActions[typeof entity]?.(entity));

        if (!userPaused && !spaceKeyPressed) return setTimeout(tryToResume, 500);
        
        spaceKeyPressed = false;
        document.activeElement?.blur();
    }

    function playHandler() {
        userPaused = false;
        spaceKeyPressed = false;
        document.activeElement?.blur();
    }

    async function tryToResume() {
        try {
            if (videoElement?.paused && !userPaused) {
                await videoElement?.play();

                updateStatusText();

                const confirmButton = await findElement(DOMSelectors.ConfirmButton);
                confirmButton?.click();
            }
        } catch (err) {
            console.warn("Couldn't resume video playback.\n", err);
        }
    }

    function findElement(selector, timeout = 1200, attempts) {
        return new Promise(function (r) {
            let elementRef = document.querySelector(selector);
            
            if (elementRef) r(elementRef);

            let intervelId = setInterval(function () {
                elementRef = document.querySelector(selector);

                if (elementRef || (typeof attempts === "number" && attempts <= 0)) {
                    clearInterval(intervelId);
                    return r(elementRef);
                }

                if (typeof attempts === "number" && attempts > 0) attempts--;
            }, timeout);
        });
    }
})();