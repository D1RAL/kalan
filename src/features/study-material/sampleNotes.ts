/** Ready-made notes so anyone can try Kalan in one click (one English, one French). */
export interface SampleNotes {
  title: string;
  text: string;
}

export const SAMPLE_EN: SampleNotes = {
  title: 'Photosynthesis — Biology, chapter 4',
  text: `Photosynthesis is the process by which green plants, algae and some bacteria convert light energy into chemical energy stored in glucose. It takes place mainly in the chloroplasts of leaf cells, which contain the green pigment chlorophyll.

The overall equation is: 6 CO2 + 6 H2O + light energy → C6H12O6 + 6 O2. Carbon dioxide enters the leaf through small pores called stomata, while water is absorbed by the roots and carried up to the leaves through the xylem.

Photosynthesis happens in two stages. The light-dependent reactions take place in the thylakoid membranes: chlorophyll absorbs light, water molecules are split (photolysis), oxygen is released as a by-product, and the energy carriers ATP and NADPH are produced. The light-independent reactions, also called the Calvin cycle, take place in the stroma: the enzyme RuBisCO fixes carbon dioxide, and ATP and NADPH are used to build glucose.

Three main factors limit the rate of photosynthesis: light intensity, carbon dioxide concentration and temperature. Above about 40 °C, enzymes such as RuBisCO start to denature and the rate falls sharply.

Photosynthesis matters because it produces the oxygen that most living things need for respiration and forms the base of almost every food chain. It also removes carbon dioxide from the atmosphere, which helps regulate the climate.`,
};

export const SAMPLE_FR: SampleNotes = {
  title: 'L’indépendance de la Côte d’Ivoire — Histoire',
  text: `La Côte d’Ivoire devient officiellement une colonie française en 1893, avec Grand-Bassam comme première capitale. L’économie coloniale repose sur les plantations de café et de cacao, et sur le travail forcé imposé aux populations.

En 1944, Félix Houphouët-Boigny fonde le Syndicat agricole africain (SAA) pour défendre les planteurs africains. Élu député à l’Assemblée constituante française en 1945, il fait voter la loi du 11 avril 1946, dite loi Houphouët-Boigny, qui abolit le travail forcé dans les colonies françaises. La même année naît le Parti démocratique de Côte d’Ivoire (PDCI), qui devient la section ivoirienne du Rassemblement démocratique africain (RDA).

La loi-cadre Defferre de 1956 accorde une autonomie interne aux territoires de l’Afrique-Occidentale française. Après le référendum de 1958, la Côte d’Ivoire devient une république autonome au sein de la Communauté française.

L’indépendance est proclamée le 7 août 1960. Houphouët-Boigny devient le premier président de la République et le reste jusqu’à sa mort en 1993. Les années 1960 et 1970 sont marquées par une forte croissance économique, appelée « miracle ivoirien », portée par le café et le cacao. En 1983, Yamoussoukro devient la capitale politique, tandis qu’Abidjan reste la capitale économique.`,
};
