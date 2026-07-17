export function getRequiredElement(selector, root = document) {
  const element = root.querySelector(selector);

  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}

export function removeChildren(element) {
  while (element.firstChild) {
    element.firstChild.remove();
  }
}
