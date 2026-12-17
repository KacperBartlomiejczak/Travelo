// Single place for screenshot paths and pixel sizes; swap files here when fresh ones land.
const shot = (name: string) => ({ src: `/screenshots/${name}.png`, width: 1080, height: 2400 });

export const SHOTS = {
  home: shot('home-details'),
  wizardFlights: shot('wizard-flights'),
  expenses: shot('expenses'),
  discover: shot('discover'),
  plan: shot('plan'),
  // Not used yet: plan-day.png is added later; switch Features to it once the file exists.
  planDay: shot('plan-day'),
  sidePanel: shot('side-panel'),
};
