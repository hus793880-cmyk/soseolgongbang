import type {
  ChapterStatus,
  CharacterStatus,
  EditorFont,
  Genre,
  PlotAct,
  PlotPriority,
  PlotStage,
  RelationType,
  WorldCategory,
} from '../types/models';

export const GENRES: Genre[] = [
  '판타지',
  '현대판타지',
  '무협',
  '로판',
  '로맨스',
  'SF',
  '미스터리',
  '대체역사',
  '기타',
];

export const CHAPTER_STATUSES: ChapterStatus[] = ['초안', '수정 중', '완료', '발행 예정'];

export const CHARACTER_STATUSES: CharacterStatus[] = ['생존', '사망', '실종', '불명'];

export const RELATION_TYPES: RelationType[] = [
  '우호',
  '적대',
  '가족',
  '스승/제자',
  '연인',
  '동료',
  '라이벌',
  '기타',
];

export const WORLD_CATEGORIES: WorldCategory[] = [
  '세계관 개요',
  '국가/세력',
  '지리/장소',
  '종족',
  '직업/클래스',
  '스킬/능력',
  '아이템',
  '마법/시스템',
  '사건/연표',
  '용어사전',
  '기타',
];

export const PLOT_STAGES: PlotStage[] = ['구상', '집필 중', '완료'];
export const PLOT_ACTS: PlotAct[] = ['1막', '2막', '3막', '기타'];
export const PLOT_PRIORITIES: PlotPriority[] = ['높음', '보통', '낮음'];
export const SCHEDULE_DAYS = ['월', '화', '수', '목', '금', '토', '일'];

export const EDITOR_FONTS: { label: string; value: EditorFont; css: string }[] = [
  { label: 'Noto Serif KR (명조)', value: 'Noto Serif KR', css: "'Noto Serif KR', Georgia, serif" },
  { label: '나눔명조', value: 'Nanum Myeongjo', css: "'Nanum Myeongjo', Georgia, serif" },
  { label: '고운바탕', value: 'Gowun Batang', css: "'Gowun Batang', Georgia, serif" },
  { label: 'Pretendard (고딕)', value: 'Pretendard', css: "'Pretendard Variable', 'Pretendard', sans-serif" },
];

export const MUTED_COLOR_TAGS = [
  { label: '먹색', value: '#2B2B2B' },
  { label: '송녹', value: '#2D5A3D' },
  { label: '고동', value: '#5C4033' },
  { label: '적갈', value: '#7A3E36' },
  { label: '황토', value: '#8A6D3B' },
  { label: '회갈', value: '#6E6A63' },
];

export interface ChapterTemplate {
  id: 'ep1' | 'standard' | 'blank';
  label: string;
  description: string;
  titlePrefix: string;
  contentHtml: string;
}

export const CHAPTER_TEMPLATES: ChapterTemplate[] = [
  {
    id: 'ep1',
    label: '1화 템플릿',
    description: '강렬한 도입(후킹) · 주인공 결핍 · 사건 발단 구조',
    titlePrefix: '1화. ',
    contentHtml: `<p></p><blockquote><p>[도입 후킹] 독자의 시선을 붙잡는 첫 문장이나 대사를 적어보세요.</p></blockquote><p></p><hr><p></p><blockquote><p>[전개] 주인공의 현재 상황과 결핍을 보여줍니다.</p></blockquote><p></p><hr><p></p><blockquote><p>[절단신공] 다음 화를 누르게 만드는 사건의 시작.</p></blockquote><p></p>`,
  },
  {
    id: 'standard',
    label: '기본 회차 템플릿',
    description: '장면 전환 구분선과 대화문 기본 배치',
    titlePrefix: '',
    contentHtml: `<p></p><p>“”</p><p></p><hr><p></p>`,
  },
  {
    id: 'blank',
    label: '빈 회차',
    description: '아무 서식 없이 백지에서 시작',
    titlePrefix: '',
    contentHtml: `<p></p>`,
  },
];
