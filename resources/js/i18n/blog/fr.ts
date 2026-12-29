import type { BlogContent } from '../blogContent';

export const BLOG_CONTENT_FR: BlogContent = {
    closeArticleAria: 'Fermer l’article',
    relatedModuleLink: 'Voir le module associé sur la page Fonctionnalités',
    trySandboxCta: 'Tester en direct dans le Sandbox',
    featuredArticle: {
        slug: 'panduan-pmk-37-2025-umkm-multi-toko',
        date: '18 décembre 2026',
        category: 'Réglementation Fiscale',
        readTime: '6 min de lecture',
        title: 'Comment les vendeurs multi-boutiques suivent le seuil de Rp 500 millions (PMK 37/2025)',
        excerpt:
            'La retenue de 0,5 % d’impôt PPh 22 par les marketplaces impose de cumuler le chiffre d’affaires entre boutiques, séparer les coupons vendeur des subventions plateforme et rapprocher les relevés Coretax DJP.',
        image: '/images/credix/team-reconcile.jpg',
        imageAlt: 'Deux commerçants rapprochant des rapports de versement et des registres fiscaux',
        paragraphs: [
            'De nombreux petits vendeurs pensent que le plafond annuel exonéré de PPh 22 de Rp 500 millions est calculé séparément pour chaque compte Shopee, TikTok Shop et Tokopedia. En réalité, ce seuil s’applique de façon cumulée à un seul NIK ou NPWP à 16 chiffres par année fiscale.',
            'Une autre erreur fréquente consiste à déduire les bons subventionnés par la plateforme de la base imposable (DPP). Selon la règle, seules les remises financées par le vendeur réduisent la DPP, tandis que les subventions promotionnelles de la marketplace restent dans le chiffre d’affaires brut.',
            'Dans Nusawache, le module fiscal cumule les revenus entre boutiques sur le serveur Rust, sépare les coupons vendeur des subventions plateforme, alerte dès 85 % du quota et prépare le CSV Coretax à verrouiller par le propriétaire au Portail C.',
        ],
        takeaways: [
            'Le plafond annuel de Rp 500 millions est cumulé sur toutes les boutiques d’un même NIK ou NPWP.',
            'Les coupons financés par le vendeur réduisent la base imposable, contrairement aux subventions plateforme.',
            'Rapprochez les récapitulatifs mensuels e-Bupot des règlements avant de déclarer sur Coretax DJP.',
        ],
    },
    articles: [
        {
            slug: 'anatomi-selisih-pencairan-shopee-tiktok',
            date: '14 décembre 2026',
            category: 'Audit des Versements',
            readTime: '5 min de lecture',
            title: 'Cinq retenues marketplace qui échappent souvent au contrôle manuel',
            excerpt:
                'Des frais de programmes promotionnels cumulés aux frais de retour COD facturés deux fois : repérez les écarts qui grignotent votre trésorerie.',
            image: '/images/credix/umkm-packing.jpg',
            imageAlt: 'Employé e-commerce vérifiant les bordereaux et étiquettes sur des cartons',
            paragraphs: [
                'Lorsque des dizaines ou centaines de commandes sont réglées ensemble, le résumé de solde du portail vendeur explique rarement pourquoi le montant net reçu est inférieur aux prévisions.',
                'La vérification par numéro de commande révèle souvent cinq schémas : hausse de commission de catégorie, double frais de livraison gratuite, écart de poids volumétrique, retour COD facturé deux fois et colis perdus hors délai de réclamation.',
                'Nusawache classe les commandes problématiques selon les heures restantes pour réclamer et le montant de l’écart afin de traiter les priorités en premier.',
            ],
            takeaways: [
                'Vérifiez le versement net par numéro de commande et pas seulement le solde hebdomadaire.',
                'Traitez en priorité les litiges à moins de 48 heures de l’échéance pour préserver vos droits.',
                'Rassemblez photos de balance et étiquettes dans un seul PDF avant d’envoyer une contestation.',
            ],
        },
        {
            slug: 'membongkar-bleeding-sku-perang-voucher',
            date: '10 décembre 2026',
            category: 'Marge Produit',
            readTime: '5 min de lecture',
            title: 'Pourquoi vos meilleures ventes peuvent perdre de l’argent avec promos et affiliés',
            excerpt:
                'Un fort volume de commandes ne garantit pas une trésorerie saine. Calculez la marge nette réelle après coût d’achat, commissions d’affiliation, publicité et retours COD.',
            image: '/images/credix/calc-desk.jpg',
            imageAlt: 'Mains utilisant une calculatrice pour calculer la marge nette par produit',
            paragraphs: [
                'Vendre sur une marketplace implique aujourd’hui plusieurs couches de coûts au-delà des frais de base : livraison gratuite, coupons de campagne, commissions de créateurs affiliés, publicité et pertes d’emballage lors d’un refus COD.',
                'Si un produit affiche déjà une faible marge et cumule une remise boutique plus 10 % d’affiliation, chaque commande supplémentaire finit par réduire le solde de trésorerie.',
                'Le module d’économie unitaire et le simulateur de prix de Nusawache calculent le bénéfice net réel par SKU à partir des versements, pour tester prix ou limites COD avant validation au Portail B.',
            ],
            takeaways: [
                'Intégrez publicité, affiliation et réserve de retours COD dans la marge nette par SKU.',
                'Simulez vos changements de prix et de promo avant de les publier.',
                'Utilisez le plafond du Portail B pour soumettre toute hausse supérieure à 10 % au propriétaire.',
            ],
        },
        {
            slug: 'strategi-zona-merah-cod',
            date: '6 décembre 2026',
            category: 'Opérations COD',
            readTime: '4 min de lecture',
            title: 'Réduire les pertes de retours COD sans couper les ventes des zones sûres',
            excerpt:
                'Les taux d’échec COD varient fortement d’une région à l’autre. La cartographie par province aide à cibler les zones à risque sans désactiver le COD partout.',
            image: '/images/credix/courier-van-cod.jpg',
            imageAlt: 'Livreur chargeant des colis dans une camionnette tout en consultant sa tablette',
            paragraphs: [
                'Couper totalement le paiement à la livraison (COD) réduit souvent les ventes dans la mode et les produits du quotidien. À l’inverse, le laisser ouvert sans limite dans les zones à fort refus fait exploser les frais de retour.',
                'La méthode équilibrée consiste à mesurer le taux de retour par province à partir de votre historique, puis à limiter le COD ou demander une confirmation par message dans les zones sensibles.',
                'La carte COD de Nusawache agrège les colis retournés et le coût total de retour plus emballage par province pour éclairer les décisions au Portail B.',
            ],
            takeaways: [
                'Séparez les régions fiables des zones à fort retour grâce à vos propres données.',
                'Appliquez une confirmation de commande ou un plafond COD dans les provinces à risque.',
                'Conservez une photo du colis avant remise au transporteur en cas de retour endommagé.',
            ],
        },
        {
            slug: 'arsitektur-tiga-gerbang-hitl',
            date: '2 décembre 2026',
            category: 'Gouvernance IA',
            readTime: '6 min de lecture',
            title: 'Pourquoi un agent IA ne doit jamais modifier prix ou fiscalité sans accord',
            excerpt:
                'L’agent IA accélère la vérification des données et classe les preuves, tandis que les décisions financières et fiscales restent entre les mains du dirigeant.',
            image: '/images/credix/umkm-ledger.jpg',
            imageAlt: 'Mains examinant et signant un document officiel d’approbation au stylo',
            paragraphs: [
                'Pour une PME, une hausse de prix accidentelle ou un verrouillage fiscal erroné impacte immédiatement les ventes et les déclarations annuelles. Les actions permanentes exigent donc un contrôle humain.',
                'Dans Nusawache, l’agent lit et calcule de manière autonome les écarts, projets de litige et simulations de marge, puis s’arrête obligatoirement aux Portails A, B et C.',
                'Chaque portail est protégé côté serveur par vérification des rôles (HTTP 403 en cas de refus), jeton signé et verrou anti-double exécution (HTTP 409).',
            ],
            takeaways: [
                'Séparez le calcul automatique de l’exécution documentaire via des portails d’approbation.',
                'Appliquez les restrictions de rôle directement sur le serveur backend.',
                'Prévoyez une note de refus afin que le système recalcule automatiquement un plan révisé.',
            ],
        },
        {
            slug: 'mode-ganda-gemini-dan-fallback-deterministik',
            date: '28 novembre 2026',
            category: 'Ingénierie Système',
            readTime: '5 min de lecture',
            title: 'Associer Google Gemini et un moteur Rust pour tourner même sans clé API',
            excerpt:
                'Comment Nusawache marie la planification en langage naturel de Google Gemini à un mode de secours déterministe dans Laravel Rust.',
            image: '/images/credix/warehouse-aisle.jpg',
            imageAlt: 'Allée d’entrepôt e-commerce bordée de rayonnages de colis',
            paragraphs: [
                'Tout confier à un modèle de langage externe expose à deux risques : panne réseau ou quota API épuisé, et erreurs arithmétiques si les montants sont estimés par génération de texte.',
                'Dans Nusawache, Google Gemini décompose les consignes et résume les constats, tandis que toutes les sommes monétaires et taxes sont calculées par des fonctions Rust sur MySQL.',
                'Si GEMINI_API_KEY est absente ou limitée, le système bascule automatiquement en simulation déterministe avec les mêmes fonctions Rust et les trois portails complets.',
            ],
            takeaways: [
                'Confiez les calculs monétaires et fiscaux au code déterministe, jamais au texte libre.',
                'Prévoyez un mode de secours respectant exactement le même contrat de fonctions.',
                'Affichez clairement le mode moteur actif dans l’interface de travail.',
            ],
        },
        {
            slug: 'evidence-vault-sha256-banding-marketplace',
            date: '24 novembre 2026',
            category: 'Preuves Entrepôt',
            readTime: '4 min de lecture',
            title: 'Constituer un dossier PDF de litige avec photos de balance hachées SHA-256',
            excerpt:
                'Les réclamations pour écart de poids ou perte de colis sont vérifiées plus vite quand photos d’étiquette, horodatage et tableau d’écarts sont réunis.',
            image: '/images/credix/seller-tablet-shelf.jpg',
            imageAlt: 'Personnel d’entrepôt enregistrant et vérifiant des colis sur étagères avec tablette',
            paragraphs: [
                'De nombreux dossiers de litige échouent parce que photos de balance, numéros de suivi et calculs restent éparpillés sur les téléphones d’entrepôt jusqu’après l’échéance.',
                'Le Coffre de Preuves de Nusawache permet à l’Administrateur Entrepôt d’archiver les photos par numéro de commande sans voir le chiffre d’affaires, avec empreinte d’intégrité SHA-256.',
                'Dès approbation du Portail A par le propriétaire, le serveur Rust génère le PDF de contestation incluant le tableau d’écarts et les hashes SHA-256 liés.',
            ],
            takeaways: [
                'Prenez et classez les photos de balance par commande avant remise au transporteur.',
                'Utilisez l’empreinte SHA-256 pour prouver qu’aucune preuve n’a été altérée.',
                'Regroupez chronologie des écarts et références de preuve dans un seul PDF lisible.',
            ],
        },
    ],
};
