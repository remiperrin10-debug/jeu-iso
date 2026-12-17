// Aldric, le fermier, dans sa maison. Quête : « Les gobelins de la boue ».
VAR aldric_rencontre = false
VAR recompense_gobelins = 10

=== aldric ===
{
- etape("gobelins") == "terminee":
  Ah, mes amis ! Grâce à vous, mes champs sont tranquilles.
- aldric_rencontre:
  Vous revoilà, {heros()}. Entrez, entrez.
- else:
  ~ aldric_rencontre = true
  Des voyageurs armés… Enfin une bonne nouvelle. Je suis Aldric, ces champs sont à moi.
}
-> hub

= hub
+ {etape("gobelins") == "" && not drapeau("vaincu:gobelins-boue")} [« Vous semblez inquiet. »]
  -> probleme
* {etape("gobelins") == "" && drapeau("vaincu:gobelins-boue")} [« Nous avons chassé les gobelins qui campaient près de la boue. »]
  -> deja_vaincus
* {etape("gobelins") == "gobelins-vaincus"} [« Les gobelins ne vous voleront plus vos poules. »]
  -> paiement
+ {etape("gobelins") == "acceptee" or etape("gobelins") == "acceptee-negociee"} [« Où sont ces gobelins, déjà ? »]
  Au sud-ouest, près de la boue. Une douzaine au moins. Méfiez-vous de leurs arcs.
  -> hub
+ {etape("amulette") == "acceptee" or etape("amulette") == "trouvee"} [« Mira nous a parlé de l’amulette. »]
  Ma femme la portait toujours. Si vous la retrouvez, Mira vous en sera reconnaissante… et moi aussi.
  -> hub
+ [« Au revoir. »]
  Que les dieux vous gardent.
  -> END

= probleme
Des gobelins. Une douzaine, qui campent près de la boue, au sud-ouest. Ils volent mes poules et ont fouillé la grange.
Ma fille Mira n’ose plus sortir. Chassez-les, et je vous donnerai dix pièces d’or.
+ [« Marché conclu. »]
  ~ quete("gobelins", "acceptee")
  Merci. Revenez me voir quand ce sera fait.
  -> hub
+ [« Dix pièces pour une douzaine de gobelins ? » (Diplomatie, DD 15)]
  -> negocier
+ [« Ce sera quinze, ou rien. » (Intimidation, DD 16)]
  -> menacer
+ [« Pas tout de suite. »]
  Je comprends. Mais ne tardez pas trop.
  -> hub

= negocier
~ temp r = jet("diplomatie", 15)
{
- r == "reussite" or r == "reussite-critique":
  ~ recompense_gobelins = 15
  ~ quete("gobelins", "acceptee-negociee")
  Hm… Vous avez raison, ce n’est pas une petite affaire. Quinze pièces, alors.
- else:
  ~ quete("gobelins", "acceptee")
  Dix pièces, c’est tout ce que j’ai. Faites-le pour Mira, à défaut de le faire pour l’or.
}
-> hub

= menacer
~ temp r = jet("intimidation", 16)
{
- r == "reussite-critique":
  ~ recompense_gobelins = 15
  ~ quete("gobelins", "acceptee-negociee")
  D’accord, d’accord ! Quinze pièces. Inutile de hausser le ton.
- r == "reussite":
  ~ recompense_gobelins = 15
  ~ marquer("aldric-froisse")
  ~ quete("gobelins", "acceptee-negociee")
  Quinze, donc. Vous êtes durs en affaires… plus durs que les gobelins, peut-être.
- else:
  ~ marquer("aldric-froisse")
  ~ quete("gobelins", "acceptee")
  Je ne me laisserai pas menacer chez moi. Dix pièces, et c’est déjà beaucoup.
}
-> hub

= paiement
~ donner_or(recompense_gobelins)
~ quete_reussie("gobelins", "terminee")
{ drapeau("aldric-froisse"):
  Voici vos {recompense_gobelins} pièces. Comptez-les, puisque vous y tenez tant.
- else:
  Merci, du fond du cœur. Voici vos {recompense_gobelins} pièces d’or, comme promis.
}
-> hub

= deja_vaincus
Vraiment ? C’était donc vous, tout ce vacarme ! Ces gobelins me volaient depuis des semaines.
Prenez ceci. Ce n’est que justice.
~ donner_or(10)
~ quete_reussie("gobelins", "terminee")
-> hub
