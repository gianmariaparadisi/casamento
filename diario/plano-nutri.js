// Plano alimentar do nutricionista (prints de 14/12 e 20/12/2026).
// Carregado automaticamente; subir `versao` faz o app reaplicar. Nomes = alimentos de foods.js.
// Cada item: [alimento prescrito, gramas, [substituições: [alimento, gramas], ...]]
// Nas listas, as "opções principais" vêm primeiro, depois as "menos convencionais".
(() => {
const FRUTAS = [['Kiwi', 130], ['Maçã', 90], ['Mamão formosa', 170], ['Abacaxi', 150], ['Acerola', 180],
  ['Ameixa crua', 102], ['Amora', 100], ['Banana prata', 65], ['Caqui', 85], ['Damasco desidratado', 18], ['Figo', 140],
  ['Goiaba vermelha', 105], ['Jaca', 60], ['Laranja lima', 140], ['Laranja pera', 140], ['Manga Tommy', 140], ['Maracujá', 100],
  ['Melancia', 200], ['Melão', 230], ['Mirtilo (blueberry)', 100], ['Morango', 200], ['Nectarina', 130], ['Pera', 110],
  ['Pêssego', 120], ['Pitaia vermelha', 270], ['Romã', 90], ['Tangerina poncã', 135], ['Uva passa', 18], ['Uva', 120]];
const PROTEINAS = [['Ovo inteiro cozido', 165], ['Ovo frito', 150], ['Atum sólido em óleo', 90], ['Bacalhau cozido', 120],
  ['Contrafilé grelhado sem gordura', 60], ['Peito de frango grelhado', 75], ['Merluza assada', 90], ['Filé de tilápia cozido', 90],
  ['Filé mignon grelhado', 75], ['Lombo suíno assado', 67.5], ['Maminha grelhada', 82.5], ['Ovo de codorna cozido', 150],
  ['Patinho moído refogado', 75], ['Patinho grelhado', 60], ['Peito de frango desfiado', 75], ['Sardinha em conserva (óleo)', 90]];
const FOLHAS = [['Agrião', 35], ['Alface', 40], ['Chicória', 60], ['Acelga', 40], ['Alface roxa', 40], ['Alho-poró', 76],
  ['Almeirão cru', 48], ['Aspargo cozido', 30], ['Bertalha refogada', 50], ['Broto de alfafa', 56], ['Couve manteiga crua', 44],
  ['Couve refogada', 40], ['Espinafre cru', 50], ['Espinafre refogado', 50], ['Pepino', 54], ['Rabanete cru', 60],
  ['Repolho cru', 40], ['Repolho refogado', 40], ['Repolho roxo cru', 40], ['Rúcula', 48], ['Salada de folhas', 50]];
const LEGUMES = [['Brócolis cozido', 120], ['Chuchu cozido', 90], ['Couve-flor cozida', 120], ['Abobrinha cozida', 140],
  ['Abobrinha refogada', 140], ['Berinjela cozida', 75], ['Beterraba cozida', 60], ['Beterraba crua', 32], ['Cebola cozida', 40],
  ['Cenoura baby', 60], ['Cenoura cozida', 75], ['Cenoura crua', 68], ['Jiló cozido', 60], ['Pepino', 100],
  ['Pimentão amarelo cru', 80], ['Pimentão verde cru', 80], ['Pimentão vermelho cru', 80], ['Quiabo cozido', 80],
  ['Rabanete cru', 120], ['Tomate cereja', 60], ['Tomate', 90], ['Vagem cozida', 80]];
const CARBOS = [['Mandioquinha cozida', 140], ['Batata doce cozida', 160], ['Mandioca cozida', 100], ['Arroz 7 grãos cozido', 100],
  ['Arroz branco cozido', 100], ['Arroz integral cozido', 100], ['Batata inglesa cozida', 240], ['Batata yacon cozida', 260],
  ['Cará cozido', 160], ['Inhame cozido', 120], ['Macarrão cozido', 100], ['Macarrão de arroz cozido', 100],
  ['Macarrão integral cozido', 100], ['Quinoa cozida', 160]];
const PAES = [['Cuscuz de milho cozido', 90], ['Pão de forma integral', 50], ['Pão francês', 50], ['Bolacha de arroz', 40],
  ['Goma de tapioca', 40], ['Pão de forma de milho', 50], ['Pão sírio', 46]];
const CASTANHAS = [['Castanha de caju', 20], ['Nozes', 20], ['Mix de castanhas', 25], ['Amêndoas', 20], ['Amendoim cru', 19],
  ['Avelã', 15], ['Castanha de baru', 15], ['Castanha-do-pará', 16], ['Macadâmia', 15], ['Pasta de amendoim integral', 20],
  ['Pistache torrado sem sal', 19], ['Semente de abóbora', 30], ['Semente de girassol', 15]];
const LATICINIOS = [['Queijo minas frescal', 40], ['Ricota', 70], ['Queijo minas meia cura', 40], ['Iogurte natural integral', 170],
  ['Queijo coalho', 30], ['Tofu', 100], ['Queijo cottage', 60]];

// substituições = a lista do grupo, sem a própria opção prescrita
const subs = (lista, nome) => lista.filter(([n]) => n !== nome);
const item = (nome, q, lista) => [nome, q, lista ? subs(lista, nome) : []];
// quando a quantidade prescrita é diferente da porção da lista, as trocas seguem a mesma proporção
const itemProp = (nome, q, lista) => { const ref = (lista.find(([n]) => n === nome) || [0, q])[1]; return [nome, q, subs(lista, nome).map(([n, x]) => [n, Math.round(x * q / ref / 5) * 5 || 5])]; };
const almocoJantar = () => [
  item('Acelga', 40, FOLHAS),
  item('Abobrinha cozida', 140, LEGUMES),
  item('Filé de tilápia cozido', 90, PROTEINAS),
  item('Arroz integral cozido', 100, CARBOS),
  item('Azeite de oliva', 7),
  item('Abacaxi', 150, FRUTAS),
  item('Proteína texturizada de soja (seca)', 20),
];

window.PLANO_NUTRI = {
  versao: 4,
  refeicoes: [
    {id: 'r1', name: '08:00 · Refeição 1', itens: [
      item('Ovo mexido', 150, PROTEINAS),
      item('Banana prata', 65, FRUTAS),
      item('Farelo de aveia', 30),
      item('Chia', 10),
      item('Mel', 15),
    ]},
    {id: 'r2', name: '12:00 · Refeição 2', itens: almocoJantar()},
    {id: 'r3', name: '15:00 · Refeição 3', itens: [
      item('Pasta de amendoim integral', 20, CASTANHAS),
      item('Iogurte natural integral', 170, LATICINIOS),
      item('Whey protein concentrado', 20),
    ]},
    {id: 'r4', name: '18:00 · Refeição 4', itens: almocoJantar()},
    {id: 'r5', name: '21:00 · Refeição 5', itens: [
      item('Goma de tapioca', 40, PAES),
      itemProp('Queijo minas frescal', 20, LATICINIOS),
      item('Ômega 3 (cápsula de óleo de peixe)', 3),
    ]},
  ],
};
})();
