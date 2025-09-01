const express = require("express");
const bcrypt = require("bcrypt"); // ✅ Utilise bcrypt installé
const jwt = require("jsonwebtoken");
 
// 🔑 Secret pour JWT (à mettre idéalement dans un fichier .env)
const JWT_SECRET = "ton_secret_super_secret";

module.exports = (db) => {
  const router = express.Router();

  // Route d'inscription
  router.post("/register", async (req, res) => {
    try {
      const { nom, email, mot_de_passe } = req.body;

      // Vérification des champs
      if (!nom || !email || !mot_de_passe) {
        return res.status(400).json({ message: "⚠️ Champs manquants" });
      }

      // Vérification si email déjà utilisé
      const [existing] = await db.query(
        "SELECT id FROM entreprise WHERE email = ? LIMIT 1",
        [email]
      );

      if (existing.length > 0) {
        return res.status(409).json({ message: "⚠️ Email déjà utilisé" });
      }

      // Hash du mot de passe
      const hashedPassword = await bcrypt.hash(mot_de_passe, 10);

      // Insertion en base
      await db.query(
        "INSERT INTO entreprise (nom, email, mot_de_passe) VALUES (?, ?, ?)",
        [nom, email, hashedPassword]
      );

      res.status(201).json({ message: "✅ Entreprise inscrite avec succès" });
    } catch (err) {
      console.error("❌ Erreur backend /register :", err);
      res.status(500).json({ message: "❌ Erreur serveur" });
    }
  });
   
   // --- Login ---
  

// 🔹 Route login
router.post("/login", async (req, res) => {
  try {
    const { email, mot_de_passe } = req.body;
    if (!email || !mot_de_passe) {
      return res.status(400).json({ message: "⚠️ Champs manquants" });
    }

    // 1️⃣ Chercher dans la table entreprise
    let [rows] = await db.query(
      "SELECT id, nom, email, type_user, mot_de_passe FROM entreprise WHERE email = ? LIMIT 1",
      [email]
    );

    let user = rows[0];

    // 2️⃣ Si pas trouvé, chercher dans la table gestionnaires
    if (!user) {
      [rows] = await db.query(
        "SELECT id, nom, prenom, email, telephone, type_user, password, entreprise_id FROM gestionnaires WHERE email = ? LIMIT 1",
        [email]
      );
      user = rows[0];
    }

    // 3️⃣ Vérifier si l'utilisateur existe
    if (!user) {
      return res.status(401).json({ message: "❌ Email ou mot de passe incorrect" });
    }

    // 4️⃣ Vérification du mot de passe
    const storedPassword = user.mot_de_passe || user.password;
    let passwordMatch = false;

    if (storedPassword && storedPassword.startsWith("$2b$")) {
      // cas mot de passe hashé avec bcrypt
      passwordMatch = await bcrypt.compare(mot_de_passe, storedPassword);
    } else {
      // cas mot de passe en clair (⚠️ pas sécurisé, à corriger plus tard)
      passwordMatch = mot_de_passe === storedPassword;
    }

    if (!passwordMatch) {
      return res.status(401).json({ message: "❌ Email ou mot de passe incorrect" });
    }

    // 5️⃣ Préparer le payload du token
    let payload = {
      id: user.id,
      email: user.email,
      nom: user.nom,
      prenom: user.prenom || null,
      type_user: user.type_user,
    };

    // 🔹 Si c’est une entreprise → elle est son propre entrepriseId
    if (user.type_user === "entreprise") {
      payload.entrepriseId = user.id;
      payload.entrepriseNom = user.nom;
    }

    // 🔹 Si c’est un gestionnaire → il doit être rattaché à une entreprise
    if (user.type_user === "gestionnaire") {
      const [entrepriseRows] = await db.query(
        "SELECT id, nom FROM entreprise WHERE id = ? LIMIT 1",
        [user.entreprise_id] // ⚠️ attention : il faut bien avoir `entreprise_id` dans la table gestionnaires
      );

      if (entrepriseRows.length > 0) {
        payload.entrepriseId = entrepriseRows[0].id;
        payload.entrepriseNom = entrepriseRows[0].nom;
      }
    }

    // 6️⃣ Générer token JWT
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "4h" });

    res.json({ message: "✅ Connexion réussie", token });
  } catch (err) {
    console.error("Erreur /login :", err);
    res.status(500).json({ message: "❌ Erreur serveur" });
  }
});


  return router;
};

