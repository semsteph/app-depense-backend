// src/routes/auth.js
const express = require("express");
const bcrypt = require("bcrypt");

const nodemailer = require("nodemailer");

const router = express.Router();

// ⚙️ Config transport email
const transporter = nodemailer.createTransport({
  service: "gmail", // ou ton SMTP perso
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Génération OTP aléatoire (6 chiffres)
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

module.exports = (db) => {
  // --- Mot de passe oublié ---
  router.post("/forgot-password", async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email requis" });

    try {
      // Vérifier si l’utilisateur existe dans `entreprises` ou `gestionnaires`
      const [rows] = await db.query(
        "SELECT id FROM entreprise WHERE email = ? UNION SELECT id FROM gestionnaires WHERE email = ?",
        [email, email]
      );
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: "Aucun utilisateur trouvé avec cet email" });
      }

      // Générer un code OTP
      const code = generateCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // expire dans 15 min

      // Sauvegarder en DB
      await db.query(
        "INSERT INTO password_resets (email, code, expires_at) VALUES (?, ?, ?)",
        [email, code, expiresAt]
      );

      // Envoyer l'email
      await transporter.sendMail({
        from: `"Support Gestion" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: "Réinitialisation de votre mot de passe",
        text: `Voici votre code de réinitialisation : ${code}. Il expire dans 15 minutes.`,
      });

      res.json({ success: true, message: "Code envoyé à votre email" });
    } catch (err) {
      console.error("❌ Erreur forgot-password:", err);
      res.status(500).json({ success: false, message: "Erreur serveur" });
    }
  });

  // --- Vérifier le code OTP ---
  router.post("/verify-code", async (req, res) => {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ success: false, message: "Champs manquants" });
    }

    try {
      const [rows] = await db.query(
        "SELECT * FROM password_resets WHERE email = ? AND code = ? AND used = 0 ORDER BY id DESC LIMIT 1",
        [email, code]
      );

      if (rows.length === 0) {
        return res.status(400).json({ success: false, message: "Code invalide" });
      }

      const resetRequest = rows[0];

      // Vérifier expiration
      if (new Date(resetRequest.expires_at) < new Date()) {
        return res.status(400).json({ success: false, message: "Code expiré" });
      }

      // Marquer le code comme utilisé
      await db.query("UPDATE password_resets SET used = 1 WHERE id = ?", [resetRequest.id]);

      res.json({ success: true, message: "✅ Code valide, vous pouvez réinitialiser le mot de passe" });
    } catch (err) {
      console.error("❌ Erreur verify-code:", err);
      res.status(500).json({ success: false, message: "Erreur serveur" });
    }
  });

  // --- Réinitialiser le mot de passe ---
  router.post("/reset-password", async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Champs manquants" });
    }

    try {
      // Vérifier si l’utilisateur existe et récupérer son type
      const [rows] = await db.query(
        `
        SELECT id, 'entreprise' AS type_user 
        FROM entreprise 
        WHERE email = ?
        UNION
        SELECT id, 'gestionnaire' AS type_user 
        FROM gestionnaires 
        WHERE email = ?
        `,
        [email, email]
      );

      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: "Utilisateur introuvable" });
      }

      const user = rows[0];

      // Hacher le nouveau mot de passe
      const hashedPassword = await bcrypt.hash(password, 10);

      // Mise à jour selon le type d’utilisateur
      if (user.type_user === "entreprise") {
        await db.query("UPDATE entreprise SET mot_de_passe = ? WHERE id = ?", [
          hashedPassword,
          user.id,
        ]);
      } else if (user.type_user === "gestionnaire") {
        await db.query("UPDATE gestionnaires SET mot_de_passe = ? WHERE id = ?", [
          hashedPassword,
          user.id,
        ]);
      }

      res.json({ success: true, message: "✅ Mot de passe réinitialisé avec succès" });
    } catch (err) {
      console.error("❌ Erreur reset-password:", err);
      res.status(500).json({ success: false, message: "Erreur serveur" });
    }
  });

  return router;
};
