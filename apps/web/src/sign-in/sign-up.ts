// Whether only invited addresses get a sign-in code, so the page says so to
// everyone. Keep it equal to production's SIGN_UP being "invited" in
// apps/api/wrangler.jsonc: test/sign-up.test.ts fails otherwise.
export const signUpByInvitation = true;
