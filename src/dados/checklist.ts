// Texto exato do checklist do app atual (especificação app-vistorias).
// Não alterar estes textos sem autorização.

export type TipoEstrutura = '' | 'metalica' | 'madeira' | 'mista';

export interface ItemChecklist {
  id: string;
  texto: string;
  ref?: string;
}

export interface SecaoChecklist {
  id: string;
  nome: string;
  apoio?: string;
  /** Tipos de estrutura em que a seção aparece. Vazio = sempre. */
  tipos?: TipoEstrutura[];
  itens: ItemChecklist[];
}

export const CHECKLIST: SecaoChecklist[] = [
  {
    id: 'documentacao',
    nome: 'Documentação e responsabilidade',
    apoio: 'Confirme quem responde pela estrutura antes de avaliar o físico.',
    itens: [
      { id: 'doc-art', texto: 'ART do responsável técnico pelo projeto da estrutura disponível', ref: 'CREA/CONFEA' },
      { id: 'doc-calculo', texto: 'Projeto estrutural ou memorial de cálculo disponível para conferência', ref: 'ABNT NBR 8800 / NBR 7190-1' },
      { id: 'doc-montagem', texto: 'Laudo ou termo de entrega da montagem pela empresa montadora' },
      { id: 'doc-avcb', texto: 'Licença do Corpo de Bombeiros (AVCB/PTOT) quando exigida para o evento', ref: 'IT 01/2025 e IT 12/2025 CBMESP' },
    ],
  },
  {
    id: 'fundacao',
    nome: 'Terreno, bases e ancoragem',
    itens: [
      { id: 'fun-terreno', texto: 'Terreno nivelado, firme, drenado e sem obstáculos sob a estrutura' },
      { id: 'fun-bases', texto: 'Bases, sapatas ou chapas de apoio niveladas e sem sinais de recalque' },
      { id: 'fun-ancoragem', texto: 'Ancoragem, estaiamento ou lastro contra vento instalado conforme o projeto', ref: 'ABNT NBR 6123 (ventos)' },
      { id: 'fun-deslocamento', texto: 'Sem deslocamento ou inclinação das bases após a montagem' },
    ],
  },
  {
    id: 'metalica',
    nome: 'Estrutura metálica',
    tipos: ['metalica', 'mista'],
    itens: [
      { id: 'met-corrosao', texto: 'Sem corrosão avançada, perda de seção ou perfuração nos perfis' },
      { id: 'met-deformacao', texto: 'Sem deformações, empenamento, amassados ou flechas visíveis fora do esperado' },
      { id: 'met-parafusos', texto: 'Ligações parafusadas completas, apertadas e com porcas/arruelas corretas' },
      { id: 'met-soldas', texto: 'Soldas íntegras, sem trincas, fissuras ou desplacamento visíveis' },
      { id: 'met-contraventamento', texto: 'Contraventamentos e tirantes instalados e tensionados' },
      { id: 'met-verticalidade', texto: 'Pilares, torres e mastros na vertical, sem inclinação aparente' },
      { id: 'met-pinos', texto: 'Pinos, travas e conectores de encaixe (box truss, encaixes) travados com segurança' },
    ],
  },
  {
    id: 'madeira',
    nome: 'Estrutura de madeira',
    tipos: ['madeira', 'mista'],
    itens: [
      { id: 'mad-trincas', texto: 'Peças sem trincas, rachaduras ou fendas que comprometam a seção' },
      { id: 'mad-apodrecimento', texto: 'Sem sinais de apodrecimento, mofo ou umidade excessiva' },
      { id: 'mad-cupins', texto: 'Sem sinais de ataque de cupins ou outros organismos' },
      { id: 'mad-empenamento', texto: 'Sem empenamento, torção ou arqueamento acentuado das peças' },
      { id: 'mad-ligacoes', texto: 'Ligações (pregos, parafusos, cintas e chapas metálicas) firmes e completas', ref: 'ABNT NBR 7190-1' },
      { id: 'mad-apoios', texto: 'Peças apoiadas com comprimento suficiente e sem pontas soltas' },
    ],
  },
  {
    id: 'estabilidade',
    nome: 'Estabilidade global e cargas',
    itens: [
      { id: 'est-contraventamento', texto: 'Contraventamento geral da estrutura instalado conforme projeto' },
      { id: 'est-cargas-suspensas', texto: 'Cargas suspensas (som, iluminação, telões) dentro da capacidade prevista no projeto' },
      { id: 'est-lotacao', texto: 'Lotação e sobrecarga de público/equipamentos sob controle e conforme o projeto' },
      { id: 'est-modificacoes', texto: 'Sem modificações improvisadas na estrutura após a montagem (furos, cortes, soldas)' },
    ],
  },
  {
    id: 'acessos',
    nome: 'Pisos, acessos e guarda-corpos',
    itens: [
      { id: 'ace-piso', texto: 'Piso firme, nivelado, completo e antiderrapante, sem tábuas soltas ou vãos' },
      { id: 'ace-escadas', texto: 'Escadas e rampas com corrimãos firmes e patamares adequados', ref: 'NR-18 / IT 12/2025' },
      { id: 'ace-guardacorpos', texto: 'Guarda-corpos nas bordas, desníveis e frentes de palco/arquibancada' },
      { id: 'ace-saidas', texto: 'Saídas e rotas de fuga desobstruídas e sinalizadas', ref: 'IT 12/2025 CBMESP' },
    ],
  },
  {
    id: 'entorno',
    nome: 'Entorno e condições do evento',
    itens: [
      { id: 'ent-isolamento', texto: 'Área sob e ao redor da estrutura isolada e sinalizada durante a montagem' },
      { id: 'ent-eletrica', texto: 'Distância segura de redes elétricas aéreas e instalações provisórias protegidas', ref: 'NR-10' },
      { id: 'ent-vento', texto: 'Previsão de vento e chuva avaliada para o período do evento e plano de desmobilização definido', ref: 'ABNT NBR 6123' },
    ],
  },
];

export const TIPOS_ESTRUTURA: { valor: Exclude<TipoEstrutura, ''>; rotulo: string; subtitulo: string }[] = [
  { valor: 'metalica', rotulo: 'Metálica', subtitulo: 'Estrutura metálica' },
  { valor: 'madeira', rotulo: 'Madeira', subtitulo: 'Estrutura de madeira' },
  { valor: 'mista', rotulo: 'Mista', subtitulo: 'Estrutura mista' },
];

export const ELEMENTOS = ['Palco', 'Arquibancada', 'Tenda ou cobertura', 'Passarela', 'Outro'] as const;

export type Conclusao = '' | 'apto' | 'restricoes' | 'inapto';

export const CONCLUSOES: { valor: Exclude<Conclusao, ''>; rotulo: string }[] = [
  { valor: 'apto', rotulo: 'Apto para uso' },
  { valor: 'restricoes', rotulo: 'Apto com restrições' },
  { valor: 'inapto', rotulo: 'Inapto para uso' },
];

export const BASE_NORMATIVA = [
  'ABNT NBR 8800:2024 - Projeto de estruturas de aço e de estruturas mistas de aço e concreto de edificações',
  'ABNT NBR 7190-1:2022 - Projeto de estruturas de madeira - Critérios de dimensionamento',
  'ABNT NBR 6120:2019 - Ações para o cálculo de estruturas de edificações',
  'ABNT NBR 6123:1988 - Forças devidas ao vento em edificações',
  'NR-18 - Condições e meio ambiente de trabalho na indústria da construção',
  'NR-35 - Trabalho em altura',
  'NR-10 - Segurança em instalações e serviços em eletricidade',
  'IT 12/2025 CBMESP - Centros esportivos e de exibição e ocupações temporárias',
  'IT 01/2025 CBMESP - Procedimentos de segurança contra incêndio (AVCB/PTOT)',
];

export const AVISO_APP =
  'O checklist apoia a vistoria de campo e não substitui a análise nem o laudo do responsável técnico.';

export const AVISO_RELATORIO =
  'Este relatório apoia o registro da vistoria e não substitui a análise e o laudo do responsável técnico pela estrutura.';

/** Seções que aparecem para o tipo escolhido. Sem tipo escolhido, mostra todas. */
export function secoesParaTipo(tipo: TipoEstrutura): SecaoChecklist[] {
  if (!tipo) return CHECKLIST;
  return CHECKLIST.filter((s) => !s.tipos || s.tipos.includes(tipo));
}

export const TOTAL_ITENS = CHECKLIST.reduce((n, s) => n + s.itens.length, 0);
