// Page-local rendering; the existing CMS remains the source of all monthly prices.
function priceSeasonState(prices, months) {
  const values = months.map(month => prices[month]);
  return { equal: values.every(value => value === values[0]), value: values[0] };
}
const applyMonthlyPrices = cmsApplyPrices;
cmsApplyPrices = function() {
  applyMonthlyPrices();
  const prices = cmsPriceValues(cmsPublicContent);
  const format = new Intl.NumberFormat('cs', { maximumFractionDigits: 2 });
  document.querySelectorAll('[data-season-months]').forEach(card => {
    const state = priceSeasonState(prices, card.dataset.seasonMonths.split(','));
    card.classList.toggle('has-different-prices', !state.equal);
    card.querySelector('.season-price').textContent = state.equal ? format.format(state.value) + ' €' : '';
  });
};
