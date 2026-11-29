// Recuperação assistida: sem um canal de verificação de telefone, não redefinimos senha pela web.
const forgotBox = $("#forgot-form");
const forgotField = (name) => forgotBox.querySelector(`[name=${name}]`);
const forgotButton = $("#forgot-submit");
let openingRecoveryContact = false;

$("#forgot-password-btn").addEventListener("click", () => {
  forgotBox.classList.toggle("hidden");
  if (!forgotBox.classList.contains("hidden")) {
    const typedPhone = String(
      $("#customer-login-form [name=phone]").value || "",
    ).trim();
    if (typedPhone && !forgotField("phone").value)
      forgotField("phone").value = typedPhone;
    forgotField("phone").focus();
  }
});

async function openRecoveryContact() {
  if (openingRecoveryContact) return;
  openingRecoveryContact = true;
  forgotButton.disabled = true;
  forgotButton.textContent = "Abrindo WhatsApp…";
  customerMessage("#forgot-message", "Abrindo o contato seguro com a loja…");

  // Open synchronously from the user gesture to avoid popup blockers while loading store settings.
  const popup = window.open("about:blank", "_blank");
  try {
    const settings = await api("/store");
    let number = String(settings.whatsappNumber || "").replace(/\D/g, "");
    if (number.length <= 11) number = `55${number}`;
    if (!/^\d{12,15}$/.test(number))
      throw new Error(
        "O WhatsApp da loja não está configurado. Entre em contato pelos canais oficiais do estabelecimento.",
      );

    const phone = String(forgotField("phone").value || "").trim();
    const message = `Olá! Preciso de ajuda para recuperar o acesso à minha conta do Açaí da Roça.${phone ? `\nMeu celular cadastrado: ${phone}` : ""}`;
    const url = new URL(`https://wa.me/${number}`);
    url.searchParams.set("text", message);
    if (popup && !popup.closed) {
      popup.opener = null;
      popup.location.replace(url.toString());
    } else {
      window.location.assign(url.toString());
    }
    customerMessage(
      "#forgot-message",
      "A loja vai confirmar sua identidade e orientar a recuperação. Nunca envie sua senha atual.",
    );
  } catch (error) {
    if (popup && !popup.closed) popup.close();
    customerMessage(
      "#forgot-message",
      error.message || "Não foi possível abrir o contato. Tente novamente.",
      true,
    );
    forgotButton.disabled = false;
    forgotButton.textContent = "Falar com a loja pelo WhatsApp";
    openingRecoveryContact = false;
  }
}

forgotButton.addEventListener("click", () => void openRecoveryContact());
forgotBox.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    void openRecoveryContact();
  }
});
