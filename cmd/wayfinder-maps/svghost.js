// The few browser globals the viewer modules touch while loading and painting outside a browser.
globalThis.window = {devicePixelRatio: 1};
globalThis.document = {getElementById: () => ({getContext: () => null})};
globalThis.Path2D = function (d) { this.d = d; };
