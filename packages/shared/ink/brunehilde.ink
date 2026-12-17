// Brunehilde, la marchande ambulante, près du départ. Commerce et quête « La caisse de Brunehilde ».
VAR brunehilde_rencontre = false

=== brunehilde ===
{
- etape("caisse") == "terminee":
  Mes meilleurs clients ! Qu’est-ce qui vous ferait plaisir ?
- brunehilde_rencontre:
  Ah, {heros()} ! Revenu faire des affaires ?
- else:
  ~ brunehilde_rencontre = true
  Brunehilde, marchande ambulante ! Potions, lames, arcs : tout ce qu’il faut pour rester en vie.
}
-> hub

= hub
+ [« Montrez-moi vos marchandises. »]
  ~ boutique()
  Regardez donc. Tout est de première qualité !
  -> hub
+ {etape("caisse") == ""} [« Les affaires marchent ? »]
  -> vol
* {etape("caisse") != "terminee" && a_objet("marchandises-brunehilde") > 0} [Lui rendre sa caisse.]
  -> caisse_rendue
+ {etape("amulette") != "rendue" && a_objet("amulette-mira") > 0} [« Combien pour cette amulette ? »]
  -> amulette
+ [« Au revoir. »]
  Revenez quand vous voulez !
  -> END

= vol
Couci-couça. Des gobelins ont renversé mon chariot sur la route du sud et emporté une caisse entière.
Elle est marquée d’un B au fer rouge. Sans elle, je ne gagnerai rien ce mois-ci.
+ [« Nous allons la chercher. »]
  ~ quete("caisse", "acceptee")
  Vous feriez ça ? Rapportez-la-moi et vous ne le regretterez pas.
  -> hub
+ [« Pas de chance. »]
  -> hub

= caisse_rendue
~ retirer_objet("marchandises-brunehilde", 1)
~ quete_reussie("caisse", "terminee")
Ma caisse ! Tout y est, ou presque. Que voulez-vous en échange ?
* [« Dix pièces d’or. »]
  ~ donner_or(10)
  Marché conclu. Les voici.
  -> hub
* [« Deux potions de soins. »]
  ~ donner_objet("potion-soins-mineure", 2)
  Elles sont à vous. Buvez-les à ma santé.
  -> hub

= amulette
De l’argent fin, une jolie gravure… Je vous en donne huit pièces d’or.
+ [Vendre l’amulette (8 po).]
  ~ retirer_objet("amulette-mira", 1)
  ~ donner_or(8)
  ~ marquer("amulette-vendue")
  { etape("amulette") != "":
    ~ quete_echouee("amulette", "vendue")
  }
  Affaire conclue.
  -> hub
+ [« Finalement, non. »]
  -> hub
