// 성경 66권의 정식 이름과 짧은 이름입니다. 긴 이름부터 찾습니다.
export interface BookAlias {
  name: string;
  aliases: string[];
}

export const BOOKS: BookAlias[] = [
  { name: '창세기', aliases: ['창세기', '창세', '창'] },
  { name: '출애굽기', aliases: ['출애굽기', '출애굽', '출'] },
  { name: '레위기', aliases: ['레위기', '레위', '레'] },
  { name: '민수기', aliases: ['민수기', '민수', '민'] },
  { name: '신명기', aliases: ['신명기', '신명', '신'] },
  { name: '여호수아', aliases: ['여호수아', '여호', '수아', '수'] },
  { name: '사사기', aliases: ['사사기', '사사', '삿'] },
  { name: '룻기', aliases: ['룻기', '룻'] },
  { name: '사무엘상', aliases: ['사무엘상', '삼상'] },
  { name: '사무엘하', aliases: ['사무엘하', '삼하'] },
  { name: '열왕기상', aliases: ['열왕기상', '왕상'] },
  { name: '열왕기하', aliases: ['열왕기하', '왕하'] },
  { name: '역대상', aliases: ['역대상', '대상'] },
  { name: '역대하', aliases: ['역대하', '대하'] },
  { name: '에스라', aliases: ['에스라', '스라', '스'] },
  { name: '느헤미야', aliases: ['느헤미야', '느헤', '느'] },
  { name: '에스더', aliases: ['에스더', '에스', '더'] },
  { name: '욥기', aliases: ['욥기', '욥'] },
  { name: '시편', aliases: ['시편', '시'] },
  { name: '잠언', aliases: ['잠언', '잠'] },
  { name: '전도서', aliases: ['전도서', '전도', '전'] },
  { name: '아가', aliases: ['아가', '아'] },
  { name: '이사야', aliases: ['이사야', '이사', '사'] },
  { name: '예레미야', aliases: ['예레미야', '예레', '렘'] },
  { name: '예레미야애가', aliases: ['예레미야애가', '애가', '애'] },
  { name: '에스겔', aliases: ['에스겔', '겔'] },
  { name: '다니엘', aliases: ['다니엘', '다니', '단'] },
  { name: '호세아', aliases: ['호세아', '호세', '호'] },
  { name: '요엘', aliases: ['요엘', '욜'] },
  { name: '아모스', aliases: ['아모스', '아모', '암'] },
  { name: '오바댜', aliases: ['오바댜', '오바', '옵'] },
  { name: '요나', aliases: ['요나', '욘'] },
  { name: '미가', aliases: ['미가', '미'] },
  { name: '나훔', aliases: ['나훔', '나'] },
  { name: '하박국', aliases: ['하박국', '하박', '합'] },
  { name: '스바냐', aliases: ['스바냐', '스바', '습'] },
  { name: '학개', aliases: ['학개', '학'] },
  { name: '스가랴', aliases: ['스가랴', '스가', '슥'] },
  { name: '말라기', aliases: ['말라기', '말라', '말'] },
  { name: '마태복음', aliases: ['마태복음', '마태', '마'] },
  { name: '마가복음', aliases: ['마가복음', '마가', '막'] },
  { name: '누가복음', aliases: ['누가복음', '누가', '눅'] },
  { name: '요한복음', aliases: ['요한복음', '요한', '요'] },
  { name: '사도행전', aliases: ['사도행전', '행전', '행'] },
  { name: '로마서', aliases: ['로마서', '로마', '롬'] },
  { name: '고린도전서', aliases: ['고린도전서', '고전'] },
  { name: '고린도후서', aliases: ['고린도후서', '고후'] },
  { name: '갈라디아서', aliases: ['갈라디아서', '갈라디아', '갈'] },
  { name: '에베소서', aliases: ['에베소서', '에베소', '엡'] },
  { name: '빌립보서', aliases: ['빌립보서', '빌립보', '빌'] },
  { name: '골로새서', aliases: ['골로새서', '골로새', '골'] },
  { name: '데살로니가전서', aliases: ['데살로니가전서', '살전'] },
  { name: '데살로니가후서', aliases: ['데살로니가후서', '살후'] },
  { name: '디모데전서', aliases: ['디모데전서', '딤전'] },
  { name: '디모데후서', aliases: ['디모데후서', '딤후'] },
  { name: '디도서', aliases: ['디도서', '디도', '딛'] },
  { name: '빌레몬서', aliases: ['빌레몬서', '빌레몬', '몬'] },
  { name: '히브리서', aliases: ['히브리서', '히브리', '히'] },
  { name: '야고보서', aliases: ['야고보서', '야고보', '약'] },
  { name: '베드로전서', aliases: ['베드로전서', '벧전'] },
  { name: '베드로후서', aliases: ['베드로후서', '벧후'] },
  { name: '요한일서', aliases: ['요한일서', '요일'] },
  { name: '요한이서', aliases: ['요한이서', '요이'] },
  { name: '요한삼서', aliases: ['요한삼서', '요삼'] },
  { name: '유다서', aliases: ['유다서', '유다', '유'] },
  { name: '요한계시록', aliases: ['요한계시록', '계시록', '계'] },
];

export function findBook(text: string): { name: string; alias: string; index: number } | null {
  const compact = text.replace(/\s/g, '');
  let best: { name: string; alias: string; index: number } | null = null;
  for (const book of BOOKS) {
    for (const alias of book.aliases) {
      const index = compact.indexOf(alias);
      if (index < 0) continue;
      if (!best || alias.length > best.alias.length || (alias.length === best.alias.length && index < best.index)) {
        best = { name: book.name, alias, index };
      }
    }
  }
  return best;
}
