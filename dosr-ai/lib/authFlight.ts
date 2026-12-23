// True while an email sign-up runs (lib/emailSignUp). Its new account's session lands before the email
// step answers; until then the launch gate (app/_layout.tsx) holds still and creator codes aren't filed
// (lib/creatorCode settleCreatorCode), since a refused email drops that account again.
let inFlight = false;
export const isEmailSignUpInFlight = () => inFlight;
export const setEmailSignUpInFlight = (v: boolean) => {
  inFlight = v;
};
