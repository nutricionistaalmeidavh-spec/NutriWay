import type { Food } from './nutrition.ts';
// Triagem NutriWay por FDC ID, sem declaração de ausência ou de contaminação cruzada.
// Colunas: bloquear e conferir formulação/rótulo. Vazio indica informação insuficiente.
const risks: Record<string, [string[], string[]]> = {
  'fdc-sr2018-167703': [['leite'], ['lactose']], // Cottage 1% de gordura, lactose reduzida
  'fdc-sr2018-167705': [['leite'], ['lactose']], // Parmesão com sódio reduzido
  'fdc-sr2018-167722': [['soja'], ['leite', 'lactose']], // Iogurte de tofu
  'fdc-sr2018-167735': [['leite', 'lactose'], []], // Muçarela com sódio reduzido
  'fdc-sr2018-168114': [['leite', 'lactose'], []], // Cottage 1% sem adição de sódio
  'fdc-sr2018-168141': [['leite'], ['lactose']], // Queijo suíço com pouca gordura
  'fdc-sr2018-168460': [['soja'], []], // Broto de soja no vapor
  'fdc-sr2018-168461': [['soja'], []], // Broto de soja salteado
  'fdc-sr2018-168505': [[], []], // Vagem em conserva sem sal, drenada
  'fdc-sr2018-168588': [['amêndoa'], []], // Pasta de amêndoas sem sal
  'fdc-sr2018-168592': [['amêndoa'], []], // Amêndoas torradas com mel
  'fdc-sr2018-168871': [[], []], // Painço cozido
  'fdc-sr2018-168872': [['glúten'], []], // Farelo de aveia cru
  'fdc-sr2018-168873': [['glúten'], []], // Farelo de aveia cozido
  'fdc-sr2018-168874': [[], []], // Quinoa crua
  'fdc-sr2018-168884': [['glúten'], []], // Centeio em grão
  'fdc-sr2018-168885': [['glúten'], []], // Farinha de centeio escura
  'fdc-sr2018-168886': [['glúten'], []], // Farinha de centeio média
  'fdc-sr2018-168887': [['glúten'], []], // Farinha de centeio clara
  'fdc-sr2018-168892': [['glúten'], []], // Gérmen de trigo cru
  'fdc-sr2018-168897': [[], []], // Arroz selvagem cozido
  'fdc-sr2018-168898': [[], []], // Farinha de arroz integral
  'fdc-sr2018-168899': [[], ['glúten', 'ovo']], // Macarrão de milho sem glúten seco
  'fdc-sr2018-168900': [[], ['glúten', 'ovo']], // Macarrão de milho sem glúten cozido
  'fdc-sr2018-168908': [['glúten'], ['ovo']], // Macarrão japonês somen seco
  'fdc-sr2018-168914': [[], ['glúten', 'ovo']], // Macarrão de arroz cozido
  'fdc-sr2018-168917': [[], []], // Quinoa cozida
  'fdc-sr2018-168943': [[], []], // Farinha integral de sorgo
  'fdc-sr2018-168944': [['glúten'], []], // Farinha integral de trigo mole
  'fdc-sr2018-169051': [['leite', 'lactose'], []], // Muçarela sem gordura
  'fdc-sr2018-169078': [['leite', 'lactose'], []], // Queijo cottage com vegetais
  'fdc-sr2018-169079': [['leite', 'lactose'], []], // Cream cheese com pouca gordura
  'fdc-sr2018-169137': [[], []], // Broto de feijão mungo cozido
  'fdc-sr2018-169138': [[], []], // Broto de feijão mungo salteado
  'fdc-sr2018-169141': [[], []], // Vagem cozida sem sal
  'fdc-sr2018-169282': [['soja'], []], // Soja verde crua
  'fdc-sr2018-169283': [['soja'], []], // Soja verde cozida sem sal
  'fdc-sr2018-169284': [['soja'], []], // Broto de soja cru
  'fdc-sr2018-169320': [[], []], // Vagem amarela crua
  'fdc-sr2018-169322': [[], []], // Vagem amarela cozida
  'fdc-sr2018-169410': [['gergelim'], []], // Tahine de gergelim cru moído em pedra
  'fdc-sr2018-169412': [['gergelim'], []], // Gergelim seco sem casca
  'fdc-sr2018-169699': [['glúten'], []], // Cuscuz marroquino seco
  'fdc-sr2018-169700': [['glúten'], []], // Cuscuz marroquino cozido
  'fdc-sr2018-169702': [[], []], // Painço cru
  'fdc-sr2018-169716': [[], []], // Sorgo em grão
  'fdc-sr2018-169717': [[], []], // Tapioca pérola seca
  'fdc-sr2018-169722': [['glúten'], []], // Farelo de trigo cru
  'fdc-sr2018-169725': [['glúten'], []], // Trigo germinado
  'fdc-sr2018-169726': [[], []], // Arroz selvagem cru
  'fdc-sr2018-169739': [['glúten'], []], // Farinha de cevada
  'fdc-sr2018-169740': [['glúten'], []], // Farinha de malte de cevada
  'fdc-sr2018-169741': [['glúten'], []], // Farinha de aveia parcialmente refinada
  'fdc-sr2018-169742': [[], ['glúten', 'ovo']], // Macarrão de arroz seco
  'fdc-sr2018-169745': [['glúten'], []], // Trigo espelta cru
  'fdc-sr2018-169746': [['glúten'], []], // Trigo espelta cozido
  'fdc-sr2018-169748': [[], []], // Farinha de milho branco integral
  'fdc-sr2018-169869': [['amendoim'], []], // Pasta de amendoim com sódio reduzido
  'fdc-sr2018-169898': [['leite'], ['lactose']], // Iogurte de frutas sem gordura
  'fdc-sr2018-169957': [[], []], // Broto de feijão mungo cru
  'fdc-sr2018-169963': [[], []], // Vagem congelada cozida sem sal
  'fdc-sr2018-170010': [[], []], // Ervilha torta crua
  'fdc-sr2018-170011': [[], []], // Ervilha torta cozida sem sal
  'fdc-sr2018-170017': [[], []], // Ervilha congelada cozida sem sal
  'fdc-sr2018-170104': [[], []], // Ervilha em conserva drenada sem sal
  'fdc-sr2018-170150': [['gergelim'], []], // Gergelim integral seco
  'fdc-sr2018-170151': [['gergelim'], []], // Gergelim integral torrado
  'fdc-sr2018-170152': [['gergelim'], []], // Gergelim torrado sem casca e sem sal
  'fdc-sr2018-170154': [[], []], // Semente de girassol tostada sem sal
  'fdc-sr2018-170155': [[], []], // Pasta de girassol sem sal
  'fdc-sr2018-170156': [[], []], // Farinha de girassol parcialmente desengordurada
  'fdc-sr2018-170158': [['amêndoa'], []], // Amêndoas torradas sem sal
  'fdc-sr2018-170162': [['castanha de caju'], []], // Castanha de caju crua
  'fdc-sr2018-170163': [['castanha de caju'], []], // Pasta de castanha de caju sem sal
  'fdc-sr2018-170172': [['coco'], []], // Leite de coco fresco
  'fdc-sr2018-170178': [['macadâmia'], []], // Macadâmia crua
  'fdc-sr2018-170179': [['macadâmia'], []], // Macadâmia torrada sem sal
  'fdc-sr2018-170182': [['pecã'], []], // Noz-pecã
  'fdc-sr2018-170183': [['pecã'], []], // Noz-pecã torrada sem sal
  'fdc-sr2018-170184': [['pistache'], []], // Pistache cru
  'fdc-sr2018-170185': [['pistache'], []], // Pistache torrado sem sal
  'fdc-sr2018-170186': [['noz'], []], // Noz preta seca
  'fdc-sr2018-170187': [['noz'], []], // Noz inglesa
  'fdc-sr2018-170188': [[], []], // Semente de abóbora com casca torrada sem sal
  'fdc-sr2018-170189': [['gergelim'], []], // Tahine de gergelim torrado
  'fdc-sr2018-170190': [['castanha portuguesa'], []], // Castanha portuguesa assada
  'fdc-sr2018-170283': [['glúten'], []], // Cevada descascada
  'fdc-sr2018-170284': [['glúten'], []], // Cevada perolada crua
  'fdc-sr2018-170285': [['glúten'], []], // Cevada perolada cozida
  'fdc-sr2018-170286': [[], ['glúten']], // Trigo sarraceno
  'fdc-sr2018-170287': [['glúten'], []], // Trigo para quibe cozido
  'fdc-sr2018-170289': [[], []], // Farelo de milho cru
  'fdc-sr2018-170290': [[], []], // Farinha de milho amarelo integral
  'fdc-sr2018-170418': [[], []], // Ervilha torta congelada cozida
  'fdc-sr2018-170419': [[], []], // Ervilha verde crua
  'fdc-sr2018-170420': [[], []], // Ervilha verde cozida
  'fdc-sr2018-170554': [[], []], // Chia, semente seca
  'fdc-sr2018-170556': [[], []], // Semente de abóbora seca sem casca
  'fdc-sr2018-170557': [[], []], // Semente de abóbora torrada sem casca e sem sal
  'fdc-sr2018-170562': [[], []], // Semente de girassol seca sem casca
  'fdc-sr2018-170563': [[], []], // Semente de girassol torrada sem sal
  'fdc-sr2018-170567': [['amêndoa'], []], // Amêndoas naturais
  'fdc-sr2018-170568': [['amêndoa'], []], // Amêndoas sem pele
  'fdc-sr2018-170571': [['castanha de caju'], []], // Castanha de caju torrada sem sal
  'fdc-sr2018-170580': [['coco'], []], // Creme de coco fresco
  'fdc-sr2018-170581': [['avelã'], []], // Avelã
  'fdc-sr2018-170582': [['avelã'], []], // Avelã sem pele
  'fdc-sr2018-170583': [['avelã'], []], // Avelã torrada sem sal
  'fdc-sr2018-170585': [['amendoim', 'oleaginosas'], []], // Mix de castanhas com amendoim torrado sem sal
  'fdc-sr2018-170591': [['pinoli'], []], // Pinoli seco
  'fdc-sr2018-170682': [[], []], // Amaranto cru
  'fdc-sr2018-170683': [[], []], // Amaranto cozido
  'fdc-sr2018-170685': [[], ['glúten']], // Trigo sarraceno torrado seco
  'fdc-sr2018-170686': [[], ['glúten']], // Trigo sarraceno torrado cozido
  'fdc-sr2018-170687': [[], ['glúten']], // Farinha integral de trigo sarraceno
  'fdc-sr2018-170688': [['glúten'], []], // Trigo para quibe seco
  'fdc-sr2018-170843': [['leite'], ['lactose']], // Queijo fontina
  'fdc-sr2018-170846': [['leite', 'lactose'], []], // Muçarela integral de baixa umidade
  'fdc-sr2018-170847': [['leite', 'lactose'], []], // Muçarela semidesnatada
  'fdc-sr2018-170850': [['leite'], ['lactose']], // Queijo provolone
  'fdc-sr2018-170851': [['leite', 'lactose'], []], // Ricota integral
  'fdc-sr2018-170886': [['leite'], ['lactose']], // Iogurte natural com pouca gordura
  'fdc-sr2018-170887': [['leite'], ['lactose']], // Iogurte natural desnatado
  'fdc-sr2018-170888': [['leite'], ['lactose']], // Iogurte de baunilha com pouca gordura
  'fdc-sr2018-170901': [['leite'], ['lactose']], // Iogurte grego de morango sem gordura
  'fdc-sr2018-170902': [['leite'], ['lactose']], // Iogurte grego de baunilha sem gordura
  'fdc-sr2018-170903': [['leite'], ['lactose']], // Iogurte grego natural com pouca gordura
  'fdc-sr2018-170905': [['leite'], ['lactose']], // Iogurte grego integral de frutas
  'fdc-sr2018-170906': [['leite'], ['lactose']], // Iogurte de baunilha sem gordura
  'fdc-sr2018-170917': [[], []], // Louro em folha
  'fdc-sr2018-170921': [[], []], // Coentro em folha seco
  'fdc-sr2018-170922': [[], []], // Coentro em grão
  'fdc-sr2018-170923': [[], []], // Cominho em grão
  'fdc-sr2018-170924': [[], ['glúten', 'mostarda']], // Curry em pó
  'fdc-sr2018-170926': [[], []], // Gengibre em pó
  'fdc-sr2018-170928': [[], []], // Manjerona seca
  'fdc-sr2018-170929': [['mostarda'], []], // Mostarda em pó
  'fdc-sr2018-170930': [[], []], // Salsa seca
  'fdc-sr2018-170931': [[], []], // Pimenta-do-reino preta
  'fdc-sr2018-170932': [[], []], // Pimenta caiena
  'fdc-sr2018-170933': [[], []], // Pimenta branca
  'fdc-sr2018-170935': [[], []], // Sálvia moída
  'fdc-sr2018-170937': [[], []], // Estragão seco
  'fdc-sr2018-170938': [[], []], // Tomilho seco
  'fdc-sr2018-171241': [['leite'], ['lactose']], // Queijo gouda
  'fdc-sr2018-171242': [['leite'], ['lactose']], // Queijo gruyère
  'fdc-sr2018-171244': [['leite', 'lactose'], []], // Muçarela semidesnatada de baixa umidade
  'fdc-sr2018-171248': [['leite', 'lactose'], []], // Ricota semidesnatada
  'fdc-sr2018-171250': [['leite'], ['lactose']], // Queijo roquefort
  'fdc-sr2018-171251': [['leite'], ['lactose']], // Queijo suíço
  'fdc-sr2018-171281': [['leite', 'lactose'], []], // Soro de leite ácido seco
  'fdc-sr2018-171283': [['leite', 'lactose'], []], // Soro de leite doce seco
  'fdc-sr2018-171295': [['leite'], ['lactose']], // Cheddar sem gordura
  'fdc-sr2018-171300': [['leite'], ['lactose']], // Iogurte grego de morango com pouca gordura
  'fdc-sr2018-171304': [['leite'], ['lactose']], // Iogurte grego natural integral
  'fdc-sr2018-171316': [[], []], // Anis em grão
  'fdc-sr2018-171317': [[], []], // Manjericão seco
  'fdc-sr2018-171320': [[], []], // Canela em pó
  'fdc-sr2018-171321': [[], []], // Cravo-da-índia moído
  'fdc-sr2018-171322': [[], []], // Endro seco
  'fdc-sr2018-171323': [[], []], // Funcho em grão
  'fdc-sr2018-171324': [[], []], // Feno-grego em grão
  'fdc-sr2018-171325': [[], []], // Alho em pó
  'fdc-sr2018-171326': [[], []], // Noz-moscada moída
  'fdc-sr2018-171327': [[], []], // Cebola em pó
  'fdc-sr2018-171328': [[], []], // Orégano seco
  'fdc-sr2018-171329': [[], []], // Páprica
  'fdc-sr2018-171330': [[], []], // Semente de papoula
  'fdc-sr2018-171333': [[], []], // Alecrim seco
  'fdc-sr2018-171955': [['peixe'], []], // Bacalhau do Atlântico fresco cru
  'fdc-sr2018-171956': [['peixe'], []], // Bacalhau do Atlântico fresco assado
  'fdc-sr2018-171970': [
    ['camarão', 'crustáceos'],
    ['leite', 'lactose', 'glúten', 'ovo', 'soja', 'sulfitos'],
  ], // Camarão empanado frito
  'fdc-sr2018-171971': [['camarão', 'crustáceos'], ['sulfitos']], // Camarão cozido, possíveis aditivos
  'fdc-sr2018-171972': [['camarão', 'crustáceos'], ['sulfitos']], // Camarão em conserva
  'fdc-sr2018-171982': [
    ['lula', 'moluscos'],
    ['leite', 'lactose', 'glúten', 'ovo', 'soja'],
  ], // Lula frita
  'fdc-sr2018-171986': [['peixe'], []], // Atum claro em água sem sal drenado
  'fdc-sr2018-171987': [['peixe'], []], // Atum branco em óleo sem sal drenado
  'fdc-sr2018-171988': [['peixe'], []], // Atum branco em água sem sal drenado
  'fdc-sr2018-171998': [['peixe'], []], // Salmão selvagem do Atlântico assado
  'fdc-sr2018-172004': [['peixe'], []], // Truta assada
  'fdc-sr2018-172005': [['peixe'], []], // Atum bonito-listrado assado
  'fdc-sr2018-172006': [['peixe'], []], // Atum albacora-laje assado
  'fdc-sr2018-172009': [['lagosta', 'crustáceos'], []], // Lagosta espinhosa cozida
  'fdc-sr2018-172175': [['leite'], ['lactose']], // Queijo azul
  'fdc-sr2018-172177': [['leite'], ['lactose']], // Queijo brie
  'fdc-sr2018-172178': [['leite'], ['lactose']], // Queijo camembert
  'fdc-sr2018-172179': [['leite', 'lactose'], []], // Cottage cremoso
  'fdc-sr2018-172180': [['leite', 'lactose'], []], // Cottage cremoso com frutas
  'fdc-sr2018-172181': [['leite', 'lactose'], []], // Cottage seco sem gordura
  'fdc-sr2018-172182': [['leite', 'lactose'], []], // Cottage 2% de gordura
  'fdc-sr2018-172183': [['ovo'], []], // Clara de ovo crua
  'fdc-sr2018-172184': [['ovo'], []], // Gema de ovo crua
  'fdc-sr2018-172185': [['ovo'], ['leite', 'lactose']], // Omelete de ovo inteiro
  'fdc-sr2018-172186': [['ovo'], []], // Ovo pochê
  'fdc-sr2018-172187': [['ovo'], ['leite', 'lactose']], // Ovo mexido
  'fdc-sr2018-172188': [['ovo'], []], // Ovo integral em pó
  'fdc-sr2018-172189': [['ovo'], []], // Ovo de pata cru
  'fdc-sr2018-172191': [['ovo'], []], // Ovo de codorna cru
  'fdc-sr2018-172197': [['leite'], ['lactose']], // Queijo de cabra duro
  'fdc-sr2018-172204': [['ovo'], []], // Clara de ovo desidratada
  'fdc-sr2018-172207': [['leite', 'lactose'], []], // Cream cheese sem gordura
  'fdc-sr2018-172208': [['leite'], ['lactose']], // Iogurte de chocolate desnatado
  'fdc-sr2018-172215': [['leite'], ['lactose']], // Provolone com gordura reduzida
  'fdc-sr2018-172231': [[], []], // Cúrcuma em pó (açafrão-da-terra)
  'fdc-sr2018-172232': [[], []], // Manjericão fresco
  'fdc-sr2018-172234': [['mostarda'], []], // Mostarda amarela preparada
  'fdc-sr2018-172237': [[], []], // Vinagre destilado
  'fdc-sr2018-172240': [[], ['sulfitos']], // Vinagre de vinho tinto
  'fdc-sr2018-172423': [['tremoço'], []], // Tremoço cru
  'fdc-sr2018-172424': [['tremoço'], []], // Tremoço cozido sem sal
  'fdc-sr2018-172435': [['amendoim'], []], // Farinha de amendoim com pouca gordura
  'fdc-sr2018-172440': [['soja'], []], // Soja torrada salgada
  'fdc-sr2018-172442': [['soja'], ['glúten']], // Missô
  'fdc-sr2018-172444': [['soja'], []], // Farinha de soja com pouca gordura
  'fdc-sr2018-172447': [['soja'], []], // Proteína concentrada de soja, extração alcoólica
  'fdc-sr2018-172451': [['soja'], []], // Tofu frito
  'fdc-sr2018-172454': [['grão-de-bico'], ['gergelim']], // Homus caseiro
  'fdc-sr2018-172458': [['amendoim'], []], // Pasta de amendoim cremosa com gordura reduzida
  'fdc-sr2018-172469': [['amendoim'], []], // Pasta de amendoim crocante sem sal
  'fdc-sr2018-172470': [['amendoim'], []], // Pasta de amendoim cremosa sem sal
  'fdc-sr2018-172473': [['glúten', 'soja'], []], // Shoyu com sódio reduzido
  'fdc-sr2018-173265': [[], ['glúten', 'ovo']], // Macarrão de milho e arroz sem glúten cozido
  'fdc-sr2018-173417': [['leite', 'lactose'], []], // Queijo cottage 1% de gordura
  'fdc-sr2018-173418': [['leite', 'lactose'], []], // Cream cheese
  'fdc-sr2018-173419': [['leite'], ['lactose']], // Queijo edam
  'fdc-sr2018-173420': [['leite'], ['lactose']], // Queijo feta
  'fdc-sr2018-173428': [['ovo'], []], // Gema de ovo desidratada
  'fdc-sr2018-173433': [['leite'], ['lactose']], // Queijo de cabra semimacio
  'fdc-sr2018-173469': [[], []], // Vinagre de maçã
  'fdc-sr2018-173686': [['peixe'], []], // Salmão selvagem do Atlântico cru
  'fdc-sr2018-173694': [['peixe'], []], // Robalo assado (espécies variadas)
  'fdc-sr2018-173708': [['peixe'], []], // Atum claro em óleo drenado
  'fdc-sr2018-173717': [['peixe'], []], // Truta arco-íris de cultivo crua
  'fdc-sr2018-173718': [['peixe'], []], // Truta arco-íris de cultivo assada
  'fdc-sr2018-173727': [[], []], // Feijão azuki cru
  'fdc-sr2018-173728': [[], []], // Feijão azuki cozido sem sal
  'fdc-sr2018-173744': [[], []], // Feijão vermelho kidney cru
  'fdc-sr2018-173749': [[], []], // Feijão branco pequeno cru
  'fdc-sr2018-173750': [[], []], // Feijão branco pequeno cozido sem sal
  'fdc-sr2018-173757': [['grão-de-bico'], []], // Grão-de-bico cozido sem sal
  'fdc-sr2018-174183': [['peixe'], []], // Anchova europeia em óleo drenada
  'fdc-sr2018-174196': [['peixe'], []], // Peixe chato tipo linguado cru
  'fdc-sr2018-174197': [['peixe'], []], // Peixe chato tipo linguado assado
  'fdc-sr2018-174204': [['siri', 'crustáceos'], []], // Siri-azul cru
  'fdc-sr2018-174205': [['siri', 'crustáceos'], []], // Siri-azul cozido
  'fdc-sr2018-174210': [['camarão', 'crustáceos'], ['sulfitos']], // Camarão cru, possíveis aditivos
  'fdc-sr2018-174211': [['lagosta', 'crustáceos'], []], // Lagosta espinhosa crua
  'fdc-sr2018-174216': [['mexilhão', 'moluscos'], []], // Mexilhão azul cru
  'fdc-sr2018-174217': [['mexilhão', 'moluscos'], []], // Mexilhão azul cozido
  'fdc-sr2018-174218': [['polvo', 'moluscos'], []], // Polvo cru
  'fdc-sr2018-174219': [['ostra', 'moluscos'], []], // Ostra do Pacífico crua
  'fdc-sr2018-174223': [['lula', 'moluscos'], []], // Lula crua
  'fdc-sr2018-174249': [['polvo', 'moluscos'], []], // Polvo cozido
  'fdc-sr2018-174250': [['ostra', 'moluscos'], []], // Ostra do Pacífico cozida
  'fdc-sr2018-174270': [['soja'], []], // Soja seca crua
  'fdc-sr2018-174271': [['soja'], []], // Soja em grãos cozida sem sal
  'fdc-sr2018-174273': [['soja'], []], // Farinha de soja integral crua
  'fdc-sr2018-174274': [['soja'], []], // Farinha de soja integral torrada
  'fdc-sr2018-174275': [['soja'], []], // Farinha de soja desengordurada
  'fdc-sr2018-174276': [['soja'], []], // Proteína isolada de soja
  'fdc-sr2018-174277': [['glúten', 'soja'], []], // Shoyu de soja e trigo
  'fdc-sr2018-174278': [['soja'], ['glúten']], // Molho de soja tamari
  'fdc-sr2018-174288': [['grão-de-bico'], []], // Farinha de grão-de-bico
  'fdc-sr2018-174295': [['soja'], ['leite', 'lactose']], // Bebida de soja com chocolate, cálcio e vitaminas A e D
  'fdc-sr2018-175119': [['peixe'], []], // Cavalinha do Atlântico crua
  'fdc-sr2018-175120': [['peixe'], []], // Cavalinha do Atlântico assada
  'fdc-sr2018-175139': [['peixe'], []], // Sardinha do Atlântico em óleo drenada com espinha
  'fdc-sr2018-175140': [['peixe'], []], // Sardinha do Pacífico em molho de tomate drenada com espinha
  'fdc-sr2018-175142': [['peixe'], []], // Robalo cru (espécies variadas)
  'fdc-sr2018-175153': [['peixe'], []], // Truta crua
  'fdc-sr2018-175156': [['peixe'], []], // Atum bonito-listrado cru
  'fdc-sr2018-175157': [['peixe'], []], // Atum branco em óleo drenado
  'fdc-sr2018-175158': [['peixe'], []], // Atum branco em água drenado
  'fdc-sr2018-175159': [['peixe'], []], // Atum albacora-laje cru
  'fdc-sr2018-175167': [['peixe'], []], // Salmão do Atlântico de cultivo cru
  'fdc-sr2018-175168': [['peixe'], []], // Salmão do Atlântico de cultivo assado
  'fdc-sr2018-175176': [['peixe'], []], // Tilápia crua
  'fdc-sr2018-175177': [['peixe'], []], // Tilápia assada
  'fdc-sr2018-175194': [[], []], // Feijão vermelho kidney cozido sem sal
  'fdc-sr2018-175202': [[], []], // Feijão branco cru
  'fdc-sr2018-175203': [[], []], // Feijão branco cozido sem sal
  'fdc-sr2018-175215': [['soja'], ['leite', 'lactose']], // Bebida de soja sem açúcar com cálcio e vitaminas A e D
  'fdc-sr2018-167702': [[], []], // Óleo de linhaça prensado a frio
  'fdc-sr2018-167742': [['vieira', 'moluscos'], []], // Vieira cozida no vapor
  'fdc-sr2018-167746': [[], []], // Limão-siciliano cru sem casca
  'fdc-sr2018-167747': [[], []], // Suco de limão-siciliano fresco
  'fdc-sr2018-167749': [[], []], // Casca de limão-siciliano crua
  'fdc-sr2018-167751': [[], ['sulfitos']], // Ameixa seca cozida sem adição de açúcar
  'fdc-sr2018-167753': [[], []], // Suco de ameixa seca em conserva
  'fdc-sr2018-167755': [[], []], // Framboesa fresca
  'fdc-sr2018-167759': [[], []], // Sapoti cru
  'fdc-sr2018-167766': [[], ['sulfitos']], // Cereja ao marasquino drenada
  'fdc-sr2018-167767': [[], []], // Abacaxi em conserva no suco drenado
  'fdc-sr2018-167771': [[], []], // Suco de maçã sem açúcar com vitamina C
  'fdc-sr2018-167772': [[], []], // Purê de maçã sem açúcar com vitamina C
  'fdc-sr2018-167785': [[], []], // Néctar de manga
  'fdc-sr2018-167786': [[], []], // Néctar de tamarindo
  'fdc-sr2018-168013': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão multigrãos
  'fdc-sr2018-168147': [['glúten'], []], // Glúten vital de trigo
  'fdc-sr2018-168154': [[], []], // Laranja kinkan crua
  'fdc-sr2018-168162': [[], ['sulfitos']], // Ameixa seca
  'fdc-sr2018-168163': [[], []], // Marmelo cru
  'fdc-sr2018-168173': [[], []], // Morango congelado sem açúcar
  'fdc-sr2018-168176': [[], []], // Goiaba-serrana crua
  'fdc-sr2018-168177': [[], []], // Pera asiática crua
  'fdc-sr2018-168195': [[], []], // Tangerina clementina crua
  'fdc-sr2018-168202': [[], []], // Maçã Golden Delicious com casca
  'fdc-sr2018-168209': [[], []], // Framboesa congelada sem açúcar
  'fdc-sr2018-168215': [[], []], // Banana-da-terra verde crua
  'fdc-sr2018-168216': [[], []], // Banana-da-terra verde cozida
  'fdc-sr2018-168249': [[], []], // Filé-mignon suíno magro cru
  'fdc-sr2018-168250': [[], []], // Filé-mignon suíno magro assado
  'fdc-sr2018-168313': [[], []], // Filé-mignon suíno magro grelhado
  'fdc-sr2018-168384': [[], []], // Broto de alfafa cru
  'fdc-sr2018-168386': [[], []], // Alcachofra cozida sem sal
  'fdc-sr2018-168389': [[], []], // Aspargo cru
  'fdc-sr2018-168390': [[], []], // Aspargo cozido drenado
  'fdc-sr2018-168397': [[], []], // Milho verde em conserva drenado e enxaguado
  'fdc-sr2018-168399': [[], []], // Milho amarelo em grãos congelado cozido sem sal
  'fdc-sr2018-168409': [[], []], // Pepino cru com casca
  'fdc-sr2018-168410': [['soja'], []], // Edamame congelado sem preparo
  'fdc-sr2018-168411': [['soja'], []], // Edamame congelado preparado
  'fdc-sr2018-168412': [[], []], // Endívia crua
  'fdc-sr2018-168413': [[], []], // Escarola cozida sem sal
  'fdc-sr2018-168421': [[], []], // Couve kale crua
  'fdc-sr2018-168424': [[], []], // Couve-rábano crua
  'fdc-sr2018-168425': [[], []], // Couve-rábano cozida
  'fdc-sr2018-168426': [[], []], // Alho-poró cozido
  'fdc-sr2018-168431': [[], []], // Alface roxa crua
  'fdc-sr2018-168434': [[], []], // Cogumelo cremini cru
  'fdc-sr2018-168436': [[], []], // Cogumelo shiitake seco
  'fdc-sr2018-168437': [[], []], // Cogumelo shiitake cozido sem sal
  'fdc-sr2018-168441': [[], []], // Espinafre da Nova Zelândia cozido
  'fdc-sr2018-168451': [[], []], // Nabo japonês cru
  'fdc-sr2018-168452': [[], []], // Nabo japonês cozido
  'fdc-sr2018-168457': [[], []], // Alga kelp crua
  'fdc-sr2018-168458': [[], []], // Alga nori crua
  'fdc-sr2018-168463': [[], []], // Espinafre cozido sem sal
  'fdc-sr2018-168470': [[], []], // Abobrinha congelada cozida com casca
  'fdc-sr2018-168483': [[], []], // Batata-doce assada na casca, somente polpa
  'fdc-sr2018-168486': [[], []], // Taro cozido sem sal
  'fdc-sr2018-168539': [[], []], // Milho branco doce cozido
  'fdc-sr2018-168564': [[], []], // Radicchio cru
  'fdc-sr2018-168567': [[], ['sulfitos']], // Tomate seco
  'fdc-sr2018-168570': [[], []], // Pimenta chili seca ao sol
  'fdc-sr2018-168576': [[], []], // Pimenta jalapeño crua
  'fdc-sr2018-168580': [[], []], // Cogumelo ostra cru
  'fdc-sr2018-168910': [['glúten'], ['ovo']], // Macarrão integral cozido
  'fdc-sr2018-169110': [[], []], // Suco de maracujá amarelo fresco
  'fdc-sr2018-169121': [['sulfitos'], []], // Pera seca com sulfitos
  'fdc-sr2018-169131': [[], []], // Banana-da-terra madura assada
  'fdc-sr2018-169205': [[], []], // Alcachofra crua
  'fdc-sr2018-169207': [[], []], // Aspargo em conserva drenado
  'fdc-sr2018-169210': [[], []], // Broto de bambu cru
  'fdc-sr2018-169211': [[], []], // Broto de bambu cozido
  'fdc-sr2018-169212': [[], []], // Broto de bambu em conserva drenado
  'fdc-sr2018-169231': [[], []], // Gengibre fresco
  'fdc-sr2018-169238': [[], []], // Couve kale cozida
  'fdc-sr2018-169242': [[], []], // Cogumelo shiitake cru
  'fdc-sr2018-169247': [[], []], // Alface romana crua
  'fdc-sr2018-169251': [[], []], // Champignon branco cru
  'fdc-sr2018-169252': [[], []], // Champignon branco cozido
  'fdc-sr2018-169254': [[], []], // Champignon em conserva drenado
  'fdc-sr2018-169255': [[], []], // Cogumelo portobello cru
  'fdc-sr2018-169288': [[], []], // Espinafre congelado cozido sem sal
  'fdc-sr2018-169292': [[], []], // Abobrinha com casca cozida sem sal
  'fdc-sr2018-169304': [[], []], // Folha de batata-doce no vapor
  'fdc-sr2018-169382': [[], []], // Cogumelo enoki cru
  'fdc-sr2018-169384': [[], []], // Tomate seco em óleo drenado
  'fdc-sr2018-169385': [[], []], // Funcho cru, bulbo
  'fdc-sr2018-169593': [[], []], // Cacau em pó sem açúcar
  'fdc-sr2018-169594': [[], []], // Cacau alcalino em pó sem açúcar
  'fdc-sr2018-169656': [[], []], // Açúcar de confeiteiro
  'fdc-sr2018-169661': [[], []], // Xarope de bordo (maple)
  'fdc-sr2018-169738': [['glúten'], ['ovo']], // Macarrão integral seco
  'fdc-sr2018-169911': [[], []], // Melão honeydew cru
  'fdc-sr2018-169913': [[], []], // Amora de amoreira fresca
  'fdc-sr2018-169914': [[], []], // Nectarina fresca
  'fdc-sr2018-169934': [['sulfitos'], []], // Pêssego seco com sulfitos
  'fdc-sr2018-169942': [[], ['sulfitos']], // Caqui seco
  'fdc-sr2018-169969': [[], []], // Brócolis congelado picado cozido
  'fdc-sr2018-169971': [[], []], // Couve-de-bruxelas cozida
  'fdc-sr2018-169978': [[], []], // Repolho roxo cozido
  'fdc-sr2018-169979': [[], []], // Repolho chinês (acelga) cru
  'fdc-sr2018-169980': [[], []], // Repolho chinês (acelga) cozido
  'fdc-sr2018-169984': [[], []], // Cenoura congelada cozida
  'fdc-sr2018-169989': [['aipo'], []], // Aipo cozido (salsão)
  'fdc-sr2018-169991': [[], []], // Acelga suíça crua
  'fdc-sr2018-169994': [[], []], // Cebolinha francesa crua
  'fdc-sr2018-169999': [[], []], // Milho verde amarelo cozido
  'fdc-sr2018-170001': [[], []], // Cebola cozida
  'fdc-sr2018-170008': [[], []], // Cebola doce crua
  'fdc-sr2018-170050': [[], []], // Tomate vermelho maduro cozido
  'fdc-sr2018-170051': [[], []], // Tomate em conserva no suco de tomate
  'fdc-sr2018-170055': [[], []], // Molho de tomate com cogumelos em conserva
  'fdc-sr2018-170056': [[], []], // Molho de tomate com cebola em conserva
  'fdc-sr2018-170090': [[], []], // Ágar-ágar seco
  'fdc-sr2018-170096': [[], []], // Tomate amarelo cru
  'fdc-sr2018-170106': [[], []], // Pimenta chili vermelha crua
  'fdc-sr2018-170110': [[], []], // Pimentão vermelho cozido
  'fdc-sr2018-170271': [[], ['leite', 'lactose', 'soja']], // Chocolate amargo 45–59% cacau
  'fdc-sr2018-170272': [[], ['leite', 'lactose', 'soja']], // Chocolate amargo 60–69% cacau
  'fdc-sr2018-170273': [[], ['leite', 'lactose', 'soja']], // Chocolate amargo 70–85% cacau
  'fdc-sr2018-170375': [[], []], // Folha de beterraba crua
  'fdc-sr2018-170376': [[], []], // Folha de beterraba cozida
  'fdc-sr2018-170383': [[], []], // Couve-de-bruxelas crua
  'fdc-sr2018-170399': [[], []], // Couve-flor congelada cozida
  'fdc-sr2018-170401': [[], []], // Acelga suíça cozida
  'fdc-sr2018-170428': [[], []], // Pimentão verde cozido
  'fdc-sr2018-170456': [[], []], // Tomate verde cru
  'fdc-sr2018-170460': [[], []], // Purê de tomate em conserva sem sal
  'fdc-sr2018-170491': [[], []], // Suco de cenoura em conserva
  'fdc-sr2018-170495': [[], []], // Spirulina seca
  'fdc-sr2018-170496': [[], []], // Alga wakame crua
  'fdc-sr2018-170497': [[], []], // Pimenta chili verde crua
  'fdc-sr2018-170499': [[], []], // Chalota crua
  'fdc-sr2018-170501': [[], []], // Tomate triturado em conserva
  'fdc-sr2018-170545': [[], []], // Suco de tomate em conserva sem sal
  'fdc-sr2018-170859': [['leite', 'lactose'], []], // Creme de leite fresco com alto teor de gordura
  'fdc-sr2018-170894': [['leite'], ['lactose']], // Iogurte grego natural sem gordura
  'fdc-sr2018-170904': [['leite'], ['lactose']], // Kefir natural com pouca gordura (Lifeway)
  'fdc-sr2018-171016': [['gergelim'], []], // Óleo de gergelim
  'fdc-sr2018-171028': [[], []], // Óleo de semente de uva
  'fdc-sr2018-171030': [['noz'], []], // Óleo de noz
  'fdc-sr2018-171031': [['amêndoa'], []], // Óleo de amêndoa
  'fdc-sr2018-171116': [[], []], // Frango moído cru
  'fdc-sr2018-171117': [[], []], // Frango moído dourado na frigideira
  'fdc-sr2018-171410': [['amendoim'], []], // Óleo de amendoim
  'fdc-sr2018-171412': [['coco'], []], // Óleo de coco
  'fdc-sr2018-171477': [[], []], // Peito de frango sem pele assado
  'fdc-sr2018-171478': [[], []], // Peito de frango sem pele ensopado
  'fdc-sr2018-171689': [[], []], // Maçã crua sem casca
  'fdc-sr2018-171691': [['sulfitos'], []], // Maçã seca com sulfitos
  'fdc-sr2018-171697': [[], []], // Damasco fresco
  'fdc-sr2018-171706': [[], []], // Abacate da Califórnia cru
  'fdc-sr2018-171711': [[], []], // Mirtilo fresco (blueberry)
  'fdc-sr2018-171719': [[], []], // Cereja doce fresca
  'fdc-sr2018-171722': [[], []], // Cranberry fresco
  'fdc-sr2018-171724': [[], ['sulfitos']], // Uva-passa de Corinto
  'fdc-sr2018-171790': [[], []], // Carne bovina moída 5% de gordura crua
  'fdc-sr2018-171791': [[], []], // Hambúrguer bovino 5% de gordura grelhado
  'fdc-sr2018-171793': [[], []], // Hambúrguer bovino 10% de gordura na frigideira
  'fdc-sr2018-171794': [[], []], // Carne bovina moída 10% de gordura dourada na frigideira
  'fdc-sr2018-171889': [[], []], // Café coado descafeinado
  'fdc-sr2018-171891': [[], []], // Café expresso
  'fdc-sr2018-171910': [[], []], // Chá verde descafeinado em infusão
  'fdc-sr2018-171917': [[], []], // Chá verde em infusão
  'fdc-sr2018-171942': [[], ['leite', 'lactose', 'soja']], // Bebida de arroz sem açúcar
  'fdc-sr2018-172676': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão de farelo de aveia
  'fdc-sr2018-172677': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão de farelo de aveia torrado
  'fdc-sr2018-172684': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão de centeio
  'fdc-sr2018-172685': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão de centeio torrado
  'fdc-sr2018-172689': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão integral torrado
  'fdc-sr2018-172816': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão sírio branco não enriquecido
  'fdc-sr2018-172850': [[], []], // Peru moído 7% de gordura cru
  'fdc-sr2018-172851': [[], []], // Peru moído 7% de gordura na frigideira
  'fdc-sr2018-173032': [[], ['sulfitos']], // Goji berry seca
  'fdc-sr2018-173033': [[], []], // Toranja fresca (grapefruit)
  'fdc-sr2018-173039': [[], []], // Suco fresco de toranja branca
  'fdc-sr2018-173412': [['leite'], ['lactose']], // Gordura anidra de leite (manteiga clarificada)
  'fdc-sr2018-173573': [[], []], // Óleo de abacate
  'fdc-sr2018-173594': [[], ['leite', 'lactose', 'ovo', 'soja', 'mostarda']], // Maionese light
  'fdc-sr2018-173928': [[], []], // Maçã cozida sem casca
  'fdc-sr2018-173941': [['sulfitos'], []], // Damasco seco com sulfitos
  'fdc-sr2018-173946': [[], []], // Amora-preta fresca
  'fdc-sr2018-173954': [[], []], // Cereja ácida fresca
  'fdc-sr2018-173964': [[], []], // Groselha vermelha ou branca fresca
  'fdc-sr2018-174028': [[], []], // Carne bovina moída 5% de gordura dourada na frigideira
  'fdc-sr2018-174030': [[], []], // Carne bovina moída 10% de gordura crua
  'fdc-sr2018-174031': [[], []], // Hambúrguer bovino 10% de gordura grelhado
  'fdc-sr2018-174125': [[], []], // Café expresso descafeinado
  'fdc-sr2018-174256': [[], []], // Feijão mungo cru
  'fdc-sr2018-174257': [[], []], // Feijão mungo cozido sem sal
  'fdc-sr2018-174267': [['amendoim'], []], // Farinha de amendoim desengordurada
  'fdc-sr2018-174284': [[], []], // Lentilha vermelha ou rosa crua
  'fdc-sr2018-174285': [[], []], // Feijão vermelho kidney em conserva drenado
  'fdc-sr2018-174287': [[], ['leite', 'lactose', 'glúten', 'ovo', 'soja']], // Hambúrguer vegetal ou de soja antes do preparo
  'fdc-sr2018-174289': [['grão-de-bico'], ['gergelim']], // Homus industrializado
  'fdc-sr2018-174300': [['soja'], []], // Soja torrada sem adição de sal
  'fdc-sr2018-174665': [[], ['sulfitos']], // Figo seco
  'fdc-sr2018-174683': [[], []], // Uva europeia verde ou vermelha fresca
  'fdc-sr2018-174832': [['amêndoa'], ['leite', 'lactose', 'soja']], // Bebida de amêndoas sem açúcar
  'fdc-sr2018-174914': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão multigrãos torrado
  'fdc-sr2018-174916': [['glúten'], ['leite', 'lactose', 'ovo', 'soja', 'gergelim']], // Pão sírio integral
  'fdc-sr2018-168164': [[], ['sulfitos']], // Uva-passa clara sem sementes
  'fdc-sr2018-168165': [[], ['sulfitos']], // Uva-passa escura sem sementes
  'fdc-sr2018-168191': [[], []], // Tâmara Medjool
  'fdc-sr2018-169714': [[], []], // Farinha de arroz branco não enriquecida
  'fdc-sr2018-170033': [[], []], // Batata assada sem casca e sem sal
  'fdc-sr2018-170093': [[], []], // Batata assada com casca sem sal
  'fdc-sr2018-171675': [['glúten'], []], // Mingau de aveia não enriquecida com água
  'fdc-sr2018-171726': [[], []], // Tâmara Deglet Noor
  'fdc-sr2018-172449': [['soja'], []], // Tofu macio com sulfato de cálcio e nigari
  'fdc-sr2018-172475': [['soja'], []], // Tofu firme cru com sulfato de cálcio
  'fdc-sr2018-173227': [[], []], // Chá preto em infusão
  'fdc-sr2018-173800': [['grão-de-bico'], []], // Grão-de-bico em conserva drenado
  'fdc-sr2018-174100': [[], ['leite', 'lactose', 'glúten', 'ovo', 'soja']], // Pão branco sem glúten à base de arroz, amido de milho ou tapioca
  'fdc-sr2018-174102': [[], ['leite', 'lactose', 'glúten', 'ovo', 'soja']], // Pão integral sem glúten com fécula de mandioca e farinha de arroz integral
  'fdc-sr2018-174156': [[], []], // Chá de camomila em infusão
  'fdc-sr2018-174290': [['soja'], []], // Tofu extrafirme com nigari
};
export function usdaRisk(food: Food) {
  return food.source === 'USDA' ? risks[food.id] : undefined;
}
export function riskText(food: Food) {
  const risk = usdaRisk(food);
  if (!risk) return '';
  const [block, check] = risk;
  return [
    block.length ? 'Bloquear para ' + block.join(', ') : '',
    check.length ? 'Conferir rótulo ou receita para ' + check.join(', ') : '',
    'Lista de alérgenos incompleta. Verifique o produto utilizado.',
  ]
    .filter(Boolean)
    .join('. ');
}
const nuts = [
  'amêndoa',
  'castanha de caju',
  'macadâmia',
  'pecã',
  'pistache',
  'noz',
  'castanha portuguesa',
  'avelã',
  'pinoli',
];
const categories: [RegExp, string[]][] = [
  [/^camar(ao|oes)$/, ['camarão']],
  [/^mexilh(ao|oes)$/, ['mexilhão']],
  [/^macadamias?$/, ['macadâmia']],
  [/^pecas?$/, ['pecã']],
  [/^pistaches?$/, ['pistache']],
  [/^castanha portuguesa$/, ['castanha portuguesa']],
  [/^(ovos?|clara|gema|albumina)( de galinha)?$/, ['ovo']],
  [/^(soja|proteina (da |de )?soja|soya)$/, ['soja']],
  [/^amendo(ins|im)$/, ['amendoim']],
  [/^(oleaginosas?|castanhas?|frutos de casca rija|nuts)$/, ['oleaginosas', ...nuts]],
  [/^(nozes|noz)$/, ['noz', 'pecã']],
  [/^(frutos do mar|mariscos)$/, ['crustáceos', 'moluscos', 'peixe']],
  [/^crustaceos?$/, ['crustáceos']],
  [/^moluscos?$/, ['moluscos']],
  [/^peixes?$/, ['peixe']],
  [/^(gergelim|sesamo)$/, ['gergelim']],
  [/^sulfitos?$/, ['sulfitos']],
  [/^tremocos?$/, ['tremoço']],
  [/^grao de bico$/, ['grão-de-bico']],
  [/^avelas?$/, ['avelã']],
  [/^amendoas?$/, ['amêndoa']],
  [/^castanhas? (do |de )?caju$/, ['castanha de caju']],
  [/^noz peca$/, ['pecã']],
];
export function extraRisk(food: Food, term: string): 'block' | 'check' | 'free' {
  const keys = categories.find(([re]) => re.test(term))?.[1] ?? [term];
  function visit(f: Food): 'block' | 'check' | 'free' {
    const risk = usdaRisk(f);
    if (risk?.[0].some((k) => keys.includes(k))) return 'block';
    const children = f.recipe?.ingredients.map((i) => visit(i.food)) ?? [];
    if (children.includes('block')) return 'block';
    if (
      children.includes('check') ||
      risk?.[1].some((k) => keys.includes(k)) ||
      (risk?.[0].includes('oleaginosas') && keys.some((k) => nuts.includes(k)))
    )
      return 'check';
    return 'free';
  }
  return visit(food);
}
