/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

/* ------------------------------------------------------------------
   Responsive layout
   ------------------------------------------------------------------
   The bottom of the page hosts three independently positioned pieces:

       .aiToolsCont        bottom-left
       #shortcuts-section  bottom dock of shortcut icons
       #menuButton         bottom-right

   This script measures how much width each one wants and writes:

       --max-shortcut-bar-width  space the icon dock may occupy
       --ai-tools-max-w          how wide the AI tools row may grow
       --menu-button-w           measured width of the settings button
       --bottom-dock-h           total height the bottom area occupies
       --panel-max-h             max height for the top corner panels
       --shortcut-rows           how many icon rows are actually showing
       body.bottom-stacked       shortcut dock sits on its own row
       body.top-cramped          Google Apps grid tightens

   --max-shortcut-bar-width shrinks with the window, so flex-wrap on
   .shortcutsContainer reflows the icons into extra rows instead of
   keeping a single overflowing strip.

   Reads happen before writes so a resize costs one reflow. The bar
   width is never taken from the value this script itself wrote.
------------------------------------------------------------------- */

(function () {
    "use strict";

    const root = document.documentElement;
    let pending = null;
    const lastVars = {};
    let gapProbe = null;

    /* Below this width the stylesheet already stacks the page vertically. */
    const MOBILE_MAX_WIDTH = 500;
    /* Deadband so dragging across the stack threshold does not flicker. */
    const STACK_HYSTERESIS = 40;
    /* About two 50px icons plus gap; below this the bar gets its own row. */
    const MIN_BAR_WIDTH = 180;
    const MAX_VISIBLE_ROWS = 4;

    function setVar(name, value) {
        if (lastVars[name] === value) return;
        lastVars[name] = value;
        root.style.setProperty(name, value);
    }

    function readGap() {
        if (!gapProbe || !gapProbe.isConnected) {
            if (!document.body) return 30;
            gapProbe = document.createElement("div");
            gapProbe.setAttribute("aria-hidden", "true");
            gapProbe.style.cssText =
                "position:absolute;top:0;left:0;width:var(--gap);height:0;" +
                "visibility:hidden;pointer-events:none;";
            document.body.appendChild(gapProbe);
        }
        const w = gapProbe.getBoundingClientRect().width;
        return w > 0 ? w : 30;
    }

    function isVisible(el) {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function width(el) {
        return el ? Math.ceil(el.getBoundingClientRect().width) : 0;
    }

    function height(el) {
        return el ? Math.ceil(el.getBoundingClientRect().height) : 0;
    }

    function countShortcutRows(bar) {
        const items = bar.querySelectorAll(".shortcuts");
        if (!items.length) return 1;
        let rows = 0;
        let lastTop = -9999;
        items.forEach(function (el) {
            const top = el.offsetTop;
            if (Math.abs(top - lastTop) > 8) {
                rows += 1;
                lastTop = top;
            }
        });
        return Math.max(1, rows);
    }

    function applyRowMetrics(section, bar, shortcutsVisible, aiTools, menuButton, stacked, gap, vh) {
        const rows = shortcutsVisible ? Math.min(MAX_VISIBLE_ROWS, countShortcutRows(bar)) : 1;
        setVar("--shortcut-rows", String(rows));

        const sectionH = shortcutsVisible ? height(section) : 0;
        const aiH = isVisible(aiTools) ? height(aiTools) : 0;
        const menuH = isVisible(menuButton) ? height(menuButton) : 0;
        const dockH = stacked
            ? sectionH + Math.max(aiH, menuH) + gap
            : Math.max(sectionH, aiH, menuH, gap * 2) + gap;

        setVar("--bottom-dock-h", dockH + "px");
        setVar("--panel-max-h", Math.max(160, vh - 85 - gap) + "px");
    }

    function measure() {
        pending = null;
        if (!document.body) return;

        const aiTools = document.getElementById("aiToolsCont");
        const section = document.getElementById("shortcuts-section");
        const bar = document.getElementById("shortcutsContainer");
        const menuButton = document.getElementById("menuButton");

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const gap = readGap();
        const mobile = vw <= MOBILE_MAX_WIDTH;

        const aiVisible = isVisible(aiTools);
        const shortcutsVisible = isVisible(section) && isVisible(bar);
        const menuVisible = isVisible(menuButton);
        const wasStacked = document.body.classList.contains("bottom-stacked");

        const menuW = menuVisible ? width(menuButton) : 0;
        const aiWanted = aiVisible ? aiTools.scrollWidth : 0;

        const neededSideBySide = aiWanted + MIN_BAR_WIDTH + menuW + gap * 4;
        const threshold = wasStacked ? vw - STACK_HYSTERESIS : vw;
        const stacked = !mobile && aiVisible && shortcutsVisible && neededSideBySide > threshold;

        let maxBar;
        if (mobile || stacked) {
            maxBar = Math.max(MIN_BAR_WIDTH, vw - gap * 2);
        } else {
            const reserved = (aiVisible ? aiWanted : 0) + menuW + gap * 4;
            maxBar = Math.max(MIN_BAR_WIDTH, Math.min(Math.floor(vw * 0.6), vw - reserved));
        }

        const aiReserved = stacked || mobile
            ? menuW
            : (shortcutsVisible ? maxBar + menuW : menuW);
        const aiMax = Math.max(120, vw - aiReserved - gap * 4);

        setVar("--max-shortcut-bar-width", Math.floor(maxBar) + "px");
        setVar("--menu-button-w", (menuW || 50) + "px");
        setVar("--ai-tools-max-w", aiMax + "px");

        document.body.classList.toggle("bottom-stacked", stacked);
        document.body.classList.toggle("top-cramped", !mobile && vw < 760);

        requestAnimationFrame(function () {
            applyRowMetrics(section, bar, shortcutsVisible, aiTools, menuButton, stacked, gap, vh);
        });

        if (stacked !== wasStacked) schedule();
    }

    function schedule() {
        if (pending !== null) return;
        pending = requestAnimationFrame(measure);
    }

    function onReady(fn) {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", fn);
        } else {
            fn();
        }
    }

    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("orientationchange", schedule, { passive: true });
    window.addEventListener("load", schedule);

    onReady(function () {
        schedule();

        if (typeof ResizeObserver !== "undefined") {
            const ro = new ResizeObserver(schedule);
            ["shortcutsContainer", "toolsCont", "menuButton"].forEach(function (id) {
                const el = document.getElementById(id);
                if (el) ro.observe(el);
            });
        }

        if (typeof MutationObserver !== "undefined") {
            const mo = new MutationObserver(schedule);
            ["shortcutsContainer", "shortcuts-section", "toolsCont", "aiToolsCont"].forEach(function (id) {
                const el = document.getElementById(id);
                if (el) {
                    mo.observe(el, {
                        childList: true,
                        subtree: true,
                        attributes: true,
                        attributeFilter: ["style", "class"],
                    });
                }
            });
        }

        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(schedule).catch(function () { });
        }
    });
})();
