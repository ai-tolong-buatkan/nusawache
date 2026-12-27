import type { FaqStackItem } from '../../components/FaqStackingCards';

export const CONTACT_FAQS_FR: readonly FaqStackItem[] = [
    {
        q: 'Puis-je essayer Nusawache sans importer les données de ma boutique ?',
        a: 'Oui. Cliquez sur Ouvrir le Sandbox pour explorer 450 commandes fictives de Shopee, TikTok Shop et Tokopedia ainsi que les 3 portes de validation sans inscription.',
    },
    {
        q: 'Quelle est la différence entre un compte personnel et le mode Sandbox ?',
        a: 'Un compte personnel (par e-mail ou Google) démarre vide pour afficher uniquement vos données. Le Sandbox reste séparé avec 450 commandes de démonstration.',
    },
    {
        q: 'Puis-je me connecter avec mon compte Google ?',
        a: 'Oui. Les pages de connexion et d’inscription proposent Google ainsi que l’e-mail avec mot de passe.',
    },
    {
        q: 'Quels formats de marketplace Nusawache prend-il en charge ?',
        a: 'Les relevés CSV de Shopee, TikTok Shop et Tokopedia, ainsi que les récapitulatifs mensuels e-Bupot PPh 22 et les listes de coûts produits (HPP).',
    },
    {
        q: 'Et si l’ordre ou le nom des colonnes de mon CSV est différent ?',
        a: 'Inutile de modifier votre fichier cellule par cellule dans Excel. La page Import inclut une correspondance manuelle des colonnes.',
    },
    {
        q: 'Existe-t-il des fichiers CSV modèles avant l’import ?',
        a: 'Oui. Vous pouvez télécharger des exemples CSV depuis la page Import pour vérifier le format recommandé.',
    },
    {
        q: 'Que se passe-t-il si j’importe deux fois le même fichier par erreur ?',
        a: 'Le système reconnaît les numéros de commande existants et ignore les doublons afin d’éviter tout double comptage.',
    },
    {
        q: 'Qu’affiche le tableau de bord avant le premier import ?',
        a: 'Un état vide clair qui guide vers la page Import, sans chiffres fictifs ni boutiques inventées.',
    },
    {
        q: 'Dois-je renseigner le coût unitaire (HPP) de chaque produit ?',
        a: 'C’est vivement conseillé pour obtenir un bénéfice net exact par SKU. Vous pouvez mettre à jour ces coûts à tout moment dans la page Import.',
    },
    {
        q: 'Comment fonctionne le coffre de preuves pour l’entrepôt ?',
        a: 'L’équipe choisit la commande et téléverse la photo de la balance ou de l’étiquette. Elle est archivée avec une empreinte automatique pour les litiges.',
    },
    {
        q: 'Quels frais ou écarts de paiement sont contrôlés ?',
        a: 'Frais de gestion excessifs, remises cumulées en double, écarts de poids volumétrique, retours COD facturés deux fois et colis perdus non indemnisés.',
    },
    {
        q: 'Quel est le seuil minimal pour signaler un écart ?',
        a: 'Les commandes présentant un écart supérieur à 500 IDR sont automatiquement signalées pour cibler les montants significatifs.',
    },
    {
        q: 'Comment sont priorisées les réclamations ?',
        a: 'Elles sont classées selon le délai restant avant l’échéance et le montant, en plaçant les dossiers urgents en premier.',
    },
    {
        q: 'Comment les frais de retour COD en double sont-ils détectés ?',
        a: 'Le système compare l’historique des retours aux retenues du relevé et marque automatiquement les doubles facturations pour la Porte A.',
    },
    {
        q: 'À quoi sert la carte des retours COD par province ?',
        a: 'Elle regroupe les livraisons échouées et les pertes d’emballage par province afin de restreindre le COD uniquement dans les zones à risque.',
    },
    {
        q: 'Que signifient Perte, Faible et Sain dans les rapports produits ?',
        a: 'Perte correspond à une marge nette sous 0%. Faible se situe entre 0% et 8% et demande un suivi en promotion. Sain dépasse 8%.',
    },
    {
        q: 'Comment utiliser le simulateur de prix avant de changer mes tarifs ?',
        a: 'Le laboratoire Marge & COD propose 5 curseurs : bon boutique, frais admin, affiliation, taux de retour COD et subvention port. Le seuil de rentabilité se met à jour en direct.',
    },
    {
        q: 'Le simulateur prévient-il si une remise est trop élevée ?',
        a: 'Oui. Si la marge nette tombe sous 5%, un avertissement s’affiche immédiatement avant de lancer la campagne.',
    },
    {
        q: 'Nusawache détecte-t-il les hausses de frais d’un mois à l’autre ?',
        a: 'Oui. Avec des imports mensuels réguliers, le suivi compare les taux moyens du mois précédent et du mois en cours.',
    },
    {
        q: 'Que contient le PDF de contestation généré après la Porte A ?',
        a: 'La liste des commandes en litige, le paiement attendu, le montant réclamé et les références aux photos de balance et d’étiquette.',
    },
    {
        q: 'Comment est calculé le plafond de 500 millions IDR pour plusieurs boutiques ?',
        a: 'Nusawache cumule le chiffre d’affaires de toutes les boutiques liées au même identifiant fiscal (NIK ou NPWP 16 chiffres) sur l’année.',
    },
    {
        q: 'Quelle différence entre bon vendeur et subvention plateforme en fiscalité ?',
        a: 'Les bons financés par le vendeur réduisent la base imposable (DPP), contrairement aux subventions de la plateforme. Le système les sépare automatiquement.',
    },
    {
        q: 'Quand les alertes de seuil PMK 37/2025 apparaissent-elles ?',
        a: 'L’alerte précoce s’affiche à 85% du plafond de 500 millions IDR et devient urgente au-delà de 95%.',
    },
    {
        q: 'Comment le PPh 22 sur les retours est-il vérifié ?',
        a: 'En comparant les commandes retournées avec le récapitulatif mensuel e-Bupot pour repérer les retenues non corrigées.',
    },
    {
        q: 'Que contient le CSV Coretax téléchargé ?',
        a: 'Le chiffre d’affaires consolidé, les ajustements de bons vendeur, les corrections de retours et le résumé PPh 22 à 0,5% verrouillé par le propriétaire à la Porte C.',
    },
    {
        q: 'Quel est le rôle des 3 portes d’approbation (A, B et C) ?',
        a: 'La Porte A contrôle la création du PDF de litige. La Porte B contrôle les prix et règles COD. La Porte C verrouille la feuille fiscale PMK 37/2025.',
    },
    {
        q: 'Puis-je modifier les montants ou refuser un plan avant d’approuver ?',
        a: 'Oui. Vous pouvez exclure des commandes en Porte A, éditer les prix en Porte B ou refuser avec une note pour relancer un calcul.',
    },
    {
        q: 'Comment les permissions sont-elles réparties entre les 4 rôles ?',
        a: 'Le Propriétaire a tout pouvoir y compris la Porte C. La Finance gère les CSV et les Portes A/B (hausse max 10%). L’Entrepôt téléverse les photos sans voir le chiffre d’affaires. Le Comptable Externe lit et télécharge les documents verrouillés.',
    },
    {
        q: 'Comment recevoir des alertes d’échéance hors de l’application ?',
        a: 'Depuis Audit & Archives, le Propriétaire ou la Finance peut envoyer des alertes (<24h) par Telegram, e-mail ou Webhook.',
    },
    {
        q: 'Nusawache remplace-t-il un conseiller fiscal agréé ?',
        a: 'Non. Il structure les données, vérifie le PPh 22 et prépare le CSV Coretax. La déclaration finale reste à valider avec un expert-comptable.',
    },
];
