/**
 * Demo entry point. The interactive protocol view arrives in a later phase; for
 * now this just confirms the toolchain is wired up.
 */
const app = document.getElementById("app");
if (app) {
  app.textContent = "qkd-bb84: foundation ready.";
}
