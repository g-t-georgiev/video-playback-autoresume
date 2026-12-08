# @vpa/dom

DOM helpers shared by the scripts, used from TypeScript source (bundled by each app).

| Export              | Does                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| `findElement`       | Waits (MutationObserver, no polling) for a match; optional timeout, visibility filter and `AbortSignal` |
| `isVisible`         | Whether an element is rendered (`checkVisibility`)                                                      |
| `isPageActive`      | Whether the tab is shown and its window focused                                                         |
| `isActiveElement`   | Whether the focused element is a given element or matches a selector                                    |
| `blurActiveElement` | Removes focus from the focused element                                                                  |
| `whenReady`         | Resolves once the document is parsed                                                                    |
