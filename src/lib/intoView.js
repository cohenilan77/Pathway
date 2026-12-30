// Put as a ref on a question that opens in place, so it is never below the fold.
export const intoView = (element) => {
  if (!element) return;
  element.style.scrollMarginBottom = '16px';
  element.scrollIntoView({ block: 'nearest' });
};
