// Plano alimentar passado pelo nutricionista (prints de 14/12/2026).
// Carregado automaticamente quando o app ainda não tem plano. Nomes = alimentos de foods.js.
// Cada item: [alimento prescrito, gramas, [substituições: [alimento, gramas], ...]]
window.PLANO_NUTRI = {
  versao: 1,
  refeicoes: [
    {id: 'r1', name: 'Refeição 1 · 08h', itens: [
      ['Ovo frito', 150],
      ['Banana prata', 65],
      ['Farelo de aveia', 30],
      ['Chia', 10],
      ['Mel', 15],
    ]},
    {id: 'r2', name: 'Refeição 2 · 12h', itens: [
      ['Acelga', 40],
      ['Abobrinha cozida', 140],
      ['Filé de tilápia cozido', 90],
      ['Arroz integral cozido', 100],
      ['Azeite de oliva', 7],
      ['Abacaxi', 150],
      ['Proteína texturizada de soja (seca)', 20],
    ]},
    {id: 'r3', name: 'Refeição 3 · 15h', itens: [
      ['Pasta de amendoim integral', 20],
      ['Iogurte natural integral', 170],
      ['Whey protein concentrado', 20],
    ]},
    {id: 'r4', name: 'Refeição 4 · 18h', itens: [
      ['Acelga', 40],
      ['Abobrinha cozida', 140],
      ['Filé de tilápia cozido', 90],
      ['Arroz integral cozido', 100],
      ['Azeite de oliva', 7],
      ['Abacaxi', 150],
      ['Proteína texturizada de soja (seca)', 20],
    ]},
    {id: 'r5', name: 'Refeição 5 · 21h', itens: [
      ['Goma de tapioca', 40],
      ['Queijo minas frescal', 20],
      ['Ômega 3 (cápsula de óleo de peixe)', 3],
    ]},
  ],
};
