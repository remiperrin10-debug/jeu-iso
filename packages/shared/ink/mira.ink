// Mira, la fille d'Aldric, devant la maison. Quête : « L'amulette de Mira ».

=== mira ===
{
- etape("amulette") == "rendue":
  Je la porte tous les jours, maintenant. Merci encore.
- etape("amulette") == "vendue":
  Je sais ce que vous avez fait. Laissez-moi tranquille.
  -> END
- else:
  La jeune fille lève les yeux, les joues encore humides. # narration
  Bonjour…
}
-> hub

= hub
+ {etape("amulette") == ""} [« Qu’est-ce qui ne va pas ? »]
  -> histoire
* {etape("amulette") != "rendue" && etape("amulette") != "vendue" && a_objet("amulette-mira") > 0} [Lui tendre l’amulette.]
  -> rendre
+ {etape("amulette") == "acceptee"} [« Où l’as-tu perdue, exactement ? »]
  Dans la grange. Au matin, il y avait des traces de pieds griffus partout… et elle avait disparu.
  -> hub
+ [« À plus tard. »]
  -> END

= histoire
Les gobelins… Ils sont venus la nuit. Ils ont pris l’amulette de ma mère, dans la grange.
Un médaillon d’argent, avec une hirondelle gravée. C’est tout ce qui me reste d’elle.
{ drapeau("amulette-vendue"):
  -> avouer
}
+ [« Nous la retrouverons. »]
  ~ quete("amulette", "acceptee")
  Vraiment ? Oh, merci ! Faites attention, ils sont nombreux.
  -> hub
+ [« Ce ne sont pas nos affaires. »]
  Je comprends…
  -> hub

= avouer
+ [Avouer que l’amulette a été vendue à Brunehilde.]
  ~ quete_echouee("amulette", "vendue")
  Mira pâlit, puis se détourne sans un mot. # narration
  -> END
+ [Se taire.]
  -> hub

= rendre
~ retirer_objet("amulette-mira", 1)
~ quete_reussie("amulette", "rendue")
Mira serre l’amulette contre elle, sans pouvoir parler. # narration
Merci… Merci ! Tenez, prenez ça. Ma mère disait que rien ne soigne mieux.
~ donner_objet("potion-soins-inferieure", 1)
-> hub
