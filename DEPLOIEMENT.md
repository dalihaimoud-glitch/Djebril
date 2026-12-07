# Mettre le tableau de bord en ligne

Ce guide part du principe que tu n'as pas besoin de serveur à administrer : tu
connectes le code à un hébergeur et à une base PostgreSQL managée.

## Le point important avant de choisir

Ton tableau de bord sert à ton activité (tu factures des sites et un suivi SEO).
Certains hébergeurs gratuits **interdisent** cet usage sur leur offre gratuite :

| Hébergeur | Usage commercial sur l'offre gratuite |
| --- | --- |
| **Netlify Free** | Autorisé (mais 300 crédits/mois, projets possiblement suspendus si dépassé) |
| **Vercel Hobby** | **Interdit** : « usage personnel non commercial uniquement ». Un outil utilisé pour gagner de l'argent en dépend |
| **Render Free** | Autorisé, mais le site s'endort après inactivité (première visite lente) |
| **Vercel Pro** | Autorisé, environ 20 $/mois |

**Recommandation :** commence par **Netlify Free + Neon**. C'est gratuit,
l'usage commercial est autorisé, et Neon garde ta base de données disponible
même quand elle est inactive.

## Base de données : Neon

1. Crée un compte sur `neon.com` (sans carte bancaire).
2. Crée un projet, puis copie la **chaîne de connexion** PostgreSQL.
3. Elle ressemble à `postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require`.

Offre gratuite : 1 Go de stockage par projet, 100 heures de calcul par mois, la
base s'endort après 5 minutes d'inactivité et se réveille à la requête suivante
(généralement en quelques centaines de millisecondes).

## Étapes sur Netlify

1. Pousse ton code dans un dépôt **GitHub** privé.
2. Sur Netlify : **Add new site → Import an existing project**, choisis le dépôt.
3. Dans **Site configuration → Environment variables**, ajoute :

   | Variable | Valeur |
   | --- | --- |
   | `DATABASE_URL` | la chaîne de connexion Neon |
   | `STUDIO_SESSION_SECRET` | une longue valeur aléatoire |
   | `STUDIO_RESET_CODE` | ton code de secours privé |

   Génère le secret avec :
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Déploie, puis ouvre l'URL fournie.

## Créer les tables dans la base en ligne

Depuis ton ordinateur, en pointant vers ta base Neon :

```bash
DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require" npx drizzle-kit push
```

## Première connexion en ligne

Le mot de passe de départ écrit dans le code est **désactivé en production** :
c'est volontaire, il est public puisqu'il figure dans le code source.

1. Ouvre l'adresse de ton site, tu arrives sur la page de connexion.
2. Clique sur **« Mot de passe oublié ? »**.
3. Entre ton `STUDIO_RESET_CODE`, puis définis ton mot de passe personnel
   (8 caractères minimum).
4. Tu es connecté. Ce mot de passe est maintenant stocké chiffré en base.

**Fais cette étape tout de suite après le déploiement**, tant que personne
d'autre n'a eu le temps de le faire à ta place.

## Changer d'hébergeur plus tard

Quand tu auras des clients et du trafic, passe à un hébergement payant :

- **Vercel Pro** si tu veux le meilleur support de Next.js.
- **Render / Railway payant** pour garder un serveur toujours réveillé.
- **Oracle Cloud Always Free** si tu es prêt à administrer une machine toi-même.

Le changement ne demande que de recopier tes trois variables d'environnement :
le code et la base restent identiques.

## Héberger les sites de tes clients : autre sujet

Ton tableau de bord et les sites que tu livres n'ont **pas** les mêmes besoins.
Pour un site client, prends un hébergement payant adapté :

- Le client paie : un hébergement gratuit est un risque (suspendu, lent, sans support).
- Le domaine au nom du client.
- Sauvegardes automatiques et certificat SSL inclus.
- Garde un accès prestataire, pas les identifiants personnels du client.

## Vérifications après mise en ligne

- [ ] La page de connexion s'affiche et n'affiche **aucun** mot de passe.
- [ ] Le mot de passe de départ est refusé avec le message « désactivé ».
- [ ] La récupération par `STUDIO_RESET_CODE` fonctionne.
- [ ] Un mauvais mot de passe 6 fois déclenche le blocage temporaire.
- [ ] Ton domaine est en `https://`.
- [ ] Tu as noté ton code de secours dans un gestionnaire de mots de passe.
