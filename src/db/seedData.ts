import { db, ensureDefaultSettings } from './database';
import { countChars, htmlToPlainText } from '../utils/textUtils';
import type {
  Work,
  Chapter,
  Character,
  CharacterRelation,
  WorldEntry,
  PlotCard,
  Foreshadow,
  IdeaNote,
  DailyStat,
} from '../types/models';

const SEED_FLAG = 'soseolgongbang_seeded_v1';

export async function seedInitialDataIfEmpty(): Promise<void> {
  await ensureDefaultSettings();
  const workCount = await db.works.count();
  if (workCount > 0 || localStorage.getItem(SEED_FLAG)) {
    return;
  }

  const now = Date.now();
  const dayMs = 86400000;
  const workId = 'work_sample_archive';

  const work: Work = {
    id: workId,
    title: '잿빛 서고의 검성',
    genre: '판타지',
    tags: ['회귀', '서고', '검술', '제국', '성장'],
    synopsis:
      '제국 최후의 날, 금서고의 불길 속에서 죽음을 맞은 늙은 사서 검사 한서진. 눈을 뜨니 스무 살, 모든 비극이 시작되던 [[아르카디아 왕립 서고]]의 수습 사서 시절로 돌아와 있었다. 그는 지워진 기록과 잃어버린 검결을 되찾아 제국의 멸망을 막아야 한다.',
    scheduleDays: ['월', '수', '금', '토'],
    overallPlot:
      '1막: 회귀와 금서고의 첫 번째 봉인 해제\n2막: 북부 변경 원정과 검은 잉크 교단의 정체 규명\n3막: 황도 결전과 잊혀진 초대 황제의 진실',
    createdAt: now - 14 * dayMs,
    updatedAt: now - 120000,
  };

  const chapterData: { title: string; status: Chapter['status']; memo: string; html: string }[] = [
    {
      title: '1화. 타오르는 서고에서',
      status: '완료',
      memo: '프롤로그 겸 회귀 도입부. 회중시계 복선 최초 등장.',
      html: `<p>종이 타는 냄새는 늘 매캐했다.</p>
<p>@한서진 은 무너진 서가 사이로 스며드는 붉은 불빛을 바라보았다. 팔십 평생을 바쳐 지켜 온 [[아르카디아 왕립 서고]]가 하룻밤 만에 재로 변하고 있었다.</p>
<p>“사서장님, 이제 나가셔야 합니다! 지붕이 무너집니다!”</p>
<p>어린 견습 사서의 외침이 멀게 들렸다. 서진의 손에는 표지가 뜯겨 나간 얇은 책 한 권과, 바늘이 멈춘 [[은빛 회중시계]]가 쥐어져 있었다. 시계 뒷면에는 아직도 읽지 못한 고대 문자가 새겨져 있었다.</p>
<p>“늦었구나. 그때 [[검은 잉크 교단]]의 서한을 태우지 말았어야 했는데.”</p>
<p>천장이 갈라지며 불기둥이 쏟아지던 찰나, 멈춰 있던 회중시계의 초침이 거꾸로 한 칸 움직였다. 찰칵, 하는 맑은 소리와 함께 세상이 하얗게 뒤집혔다.</p>
<hr>
<p>눈을 떴을 때, 코끝을 찌른 것은 매캐한 연기가 아니라 오래된 양피지와 묵향이었다.</p>
<p>“서진! 또 서고 구석에서 졸고 있었나?”</p>
<p>익숙한 목소리에 고개를 들자, 삼십 년 전 전장에서 전사했던 스승 @도현진 이 팔짱을 낀 채 내려다보고 있었다. 손등을 내려다보니 흉터 하나 없는 스무 살의 손이었다.</p>`,
    },
    {
      title: '2화. 스무 살의 수습 사서',
      status: '완료',
      memo: '회귀 확인 및 지하 서고 출입 허가 획득 장면.',
      html: `<p>서진은 천천히 숨을 고르며 주변을 둘러보았다. 제국력 412년, 가을의 끝자락이었다. 아직 [[북부 대균열]]이 터지기까지 정확히 일 년 반이 남아 있었다.</p>
<p>“정신이 들었으면 지하 2층 고문서 분류나 마저 끝내거라. 오늘 오후에 황실 감찰관이 들른다.”</p>
<p>@도현진 이 툭 던진 열쇠 꾸러미를 받아 든 서진은 조용히 고개를 숙였다. 열쇠 가운데 녹슨 황동 열쇠 하나가 유독 차갑게 느껴졌다.</p>
<p>“스승님, 혹시 지하 3층 봉인고의 출입 장부도 함께 정리할까요?”</p>
<p>도현진의 눈썹이 미세하게 꿈틀했다.</p>
<p>“네 녀석이 거길 어떻게 알았지? 아직 수습 주제에 발 들이지 마라.”</p>
<p>서진은 대답 대신 얇게 미소 지었다. 전생에서 그는 마흔이 넘어서야 그 문 너머에 [[청명검결]]의 원본이 숨겨져 있다는 사실을 알았다.</p>`,
    },
    {
      title: '3화. 황실 감찰관 이세린',
      status: '완료',
      memo: '이세린 첫 등장. 서고 내 미묘한 긴장감 형성.',
      html: `<p>오후 네 시, 서고의 무거운 참나무 문이 열리며 빗물 냄새가 밀려들었다.</p>
<p>검은 외투의 빗방울을 털어내며 들어온 인물은 황실 직속 감찰국의 @이세린 이었다. 서진은 책장 뒤에서 먼지를 터는 척하며 그녀의 걸음을 지켜보았다.</p>
<p>“최근 서고에서 분실된 사본이 세 건 보고되었습니다. 목록을 확인하러 왔습니다.”</p>
<p>그녀의 목소리는 차분했지만 시선은 칼날처럼 예리했다. 전생에서 이세린은 [[검은 잉크 교단]]의 내통자를 끝까지 추적하다 억울한 누명을 쓰고 실각했다.</p>
<p>서진은 슬쩍 계단을 내려가 그녀 앞에 정리된 장부를 내밀었다.</p>
<p>“감찰관님, 분실된 것은 세 건이 아니라 네 건입니다. 지난주 목요일 기록이 잉크로 덮여 있더군요.”</p>
<p>이세린의 걸음이 멈췄다. 그녀는 처음으로 서진의 눈을 똑바로 들여다보았다.</p>`,
    },
    {
      title: '4화. 잉크 아래 숨겨진 이름',
      status: '완료',
      memo: '검은 잉크 교단의 첫 단서 발견.',
      html: `<p>지하 열람실의 등불 아래, @이세린 은 확대경으로 장부의 찢어진 모서리를 살폈다.</p>
<p>“평범한 먹물이 아니군. 마력이 섞인 차폐 잉크야. 수습 사서가 이걸 어떻게 알아챘지?”</p>
<p>“오래 종이를 만지다 보면 냄새로 압니다. 이 잉크에서는 [[잿빛 늪]]의 유황 냄새가 납니다.”</p>
<p>@한서진 의 차분한 대답에 이세린은 잠시 침묵했다. 그녀가 품에서 꺼낸 봉투에는 붉은 인장이 찍혀 있었다.</p>
<p>“네 이름은 기억해 두지. 만약 서고 안에서 다시 이 냄새를 맡게 되면, 감찰국으로 직접 연락해.”</p>
<p>그녀가 돌아간 뒤, 서진은 품속의 [[은빛 회중시계]]를 꺼내 보았다. 초침은 여전히 멈춰 있었지만, 시계 유리 안쪽에 희미한 서리가 맺혀 있었다.</p>`,
    },
    {
      title: '5화. 첫 번째 검결',
      status: '완료',
      memo: '새벽 수련장, 청명검결 1식 복원.',
      html: `<p>새벽 안개가 짙게 깔린 서고 뒤뜰. 서진은 목검을 쥐고 숨을 가다듬었다.</p>
<p>전생의 육체는 늙어 검기를 제대로 흘려보내지 못했지만, 지금의 몸은 달랐다. 기억 속 [[청명검결]]의 호흡법을 따라 단전을 울리자, 차가운 새벽 공기가 폐부 깊숙이 스며들었다.</p>
<p>휙—.</p>
<p>목검이 허공을 가르자, 떨어지던 낙엽 한 장이 소리도 없이 두 동강 났다.</p>
<p>“호오. 제법이군.”</p>
<p>담장 위에서 들린 낮은 목소리에 서진이 고개를 돌렸다. 붉은 머플러를 두른 용병 차림의 사내, @강무혁 이 삐딱하게 앉아 웃고 있었다.</p>
<p>“서고 심부름꾼이 쓸 검술은 아닌데. 누구한테 배웠나?”</p>`,
    },
    {
      title: '6화. 북부에서 온 전령',
      status: '수정 중',
      memo: '강무혁과 정식 대면. 북부 전선의 이상 징후 전달.',
      html: `<p>@강무혁 은 담장에서 가볍게 뛰어내리며 품에서 구겨진 서신을 꺼냈다.</p>
<p>“나는 북부 요새에서 온 전령이다. @도현진 영감님께 전할 편지가 있는데, 마침 재미있는 구경을 했군.”</p>
<p>“스승님은 지금 대열람실에 계십니다. 그런데 북부 요새라면… 벌써 [[북부 대균열]]의 전조가 시작된 겁니까?”</p>
<p>강무혁의 웃음기가 순식간에 사라졌다. 그는 눈을 가늘게 뜨며 목검을 든 서진을 훑어보았다.</p>
<p>“대균열이라는 단어를 네가 어떻게 알지? 그건 변경 수비대장 외에는 아무도 입에 올리지 않은 이름인데.”</p>
<p>서진은 잠시 말을 아꼈다. 아직 모든 패를 보여줄 때가 아니었다.</p>`,
    },
    {
      title: '7화. 지하 3층 봉인고',
      status: '수정 중',
      memo: '도현진의 허락으로 봉인고 진입. 고대 비문 발견.',
      html: `<p>북부의 서신을 읽은 @도현진 의 안색은 급격히 어두워졌다. 그는 서진을 조용히 지하 3층 철문 앞으로 데려갔다.</p>
<p>“네가 요즘 이상할 정도로 많은 걸 알고 있더구나. 묻지는 않겠다. 대신 이 문 안의 기록을 읽고 네 판단을 들려다오.”</p>
<p>철문이 열리자 수백 년 묵은 석판과 가죽 장정본들이 모습을 드러냈다. 그 중앙에는 [[초대 황제의 서약서]]가 유리관에 봉인되어 있었다.</p>
<p>서진은 서약서 하단에 적힌 문장을 읽고 숨을 멈췄다. 전생에서는 끝내 보지 못했던 마지막 한 줄이 거기 적혀 있었다.</p>
<p>‘서고가 무너지는 날, 시계는 주인을 찾아 거슬러 오른다.’</p>`,
    },
    {
      title: '8화. 그림자 속의 사제',
      status: '초안',
      memo: '적대 세력 카일렌 첫 등장. 서고 습격 암시.',
      html: `<p>같은 시각, 황도 외곽의 낡은 인쇄소 지하에서는 검은 로브를 입은 인물들이 모여 있었다.</p>
<p>단상 위에 선 [[검은 잉크 교단]]의 사제 @카일렌 은 촛불에 비친 지도 위 [[아르카디아 왕립 서고]]에 붉은 선을 그었다.</p>
<p>“감찰국 계집이 냄새를 맡기 시작했습니다. 게다가 서고의 어린 사서 하나가 예상 밖의 움직임을 보이고 있습니다.”</p>
<p>“흥, 종이 벌레들이 무엇을 할 수 있겠느냐. 보름 뒤 월식이 뜨는 밤, 지하 3층의 서약서를 회수한다.”</p>
<p>카일렌의 손끝에서 검은 잉크 방울이 떨어지며 지도 위의 서고 표시를 집어삼켰다.</p>`,
    },
    {
      title: '9화. 월식 전야의 동맹',
      status: '초안',
      memo: '한서진, 이세린, 강무혁 3인의 임시 협력 합의.',
      html: `<p>비가 추적추적 내리는 밤, 서고 별관의 작은 탁자에 세 사람이 마주 앉았다.</p>
<p>@한서진 , @이세린 , 그리고 @강무혁 . 서로 다른 목적을 가진 셋이었지만, 그들 앞에는 똑같이 [[검은 잉크 교단]]의 문장이 찍힌 밀서가 놓여 있었다.</p>
<p>“보름 뒤 월식 밤에 교단이 서고를 노립니다. 정면으로 막으면 사상자가 너무 큽니다.”</p>
<p>“그래서, 함정을 파자는 건가?” 강무혁이 검자루를 두드리며 물었다.</p>
<p>“네. 가짜 서약서를 미끼로 두고, 지하 2층 미로 서가에서 그들을 고립시킵니다.” 서진이 도면 위에 붓으로 선을 그었다.</p>
<p>이세린이 고개를 끄덕였다. “감찰국 기동대는 내가 움직이지. 단, 작전이 끝나면 네가 아는 모든 진실을 내게 말해야 해.”</p>`,
    },
    {
      title: '10화. 잿빛 밤의 첫 검',
      status: '초안',
      memo: '월식 밤 서고 방어전 개시. 1막 클라이맥스.',
      html: `<p>보름달이 서서히 붉은 그림자에 잠겨 들던 자정, [[아르카디아 왕립 서고]]의 외벽을 넘어 검은 그림자들이 스며들었다.</p>
<p>지하 2층 어둠 속에서 @한서진 은 천천히 철검을 뽑아 들었다. 쇠가 칼집을 떠나는 맑은 소리가 고요한 서가에 울려 퍼졌다.</p>
<p>“여기까지다, @카일렌 .”</p>
<p>어둠 속에서 나타난 사제의 눈이 가늘어졌다. “네놈이 감히 내 이름을 부르다니. 고작 수습 사서 주제에.”</p>
<p>서진의 품속에서 [[은빛 회중시계]]가 미세하게 진동했다. 이번 생에서는 단 한 권의 책도, 단 한 사람의 목숨도 불길에 내주지 않으리라.</p>
<p>[[청명검결]]의 푸른 검기가 서고의 어둠을 가르며 피어올랐다.</p>`,
    },
  ];

  const chapters: Chapter[] = chapterData.map((c, idx) => {
    const plain = htmlToPlainText(c.html);
    const counts = countChars(plain);
    return {
      id: `chap_sample_${idx + 1}`,
      workId,
      order: idx,
      title: c.title,
      contentHtml: c.html,
      plainText: plain,
      charCountWithSpace: counts.withSpace,
      charCountNoSpace: counts.noSpace,
      memo: c.memo,
      status: c.status,
      createdAt: now - (10 - idx) * dayMs,
      updatedAt: now - (10 - idx) * 3600000,
    };
  });

  const characters: Character[] = [
    {
      id: 'char_seojin',
      workId,
      name: '한서진',
      alias: '잿빛 사서',
      age: '20세 (정신 연령 80세)',
      gender: '남성',
      raceOrJob: '인간 / 왕립 서고 수습 사서·검사',
      appearance: '마른 체격에 짙은 먹색 머리, 항상 잉크 얼룩이 미세하게 남은 손가락.',
      personality: '차분하고 신중하며, 기록과 약속을 목숨처럼 여긴다.',
      speechStyle: '정중하고 절제된 존댓말. 감정이 격해질 때만 짧은 평어를 쓴다.',
      catchphrase: '기록은 거짓말을 하지 않습니다.',
      backstory: '전생에서 제국 최후의 사서장으로 불길 속에서 사망한 뒤 스무 살로 회귀했다.',
      abilities: '청명검결, 고대 문자 해독, 방대한 역사·마법 지식',
      weaknesses: '아직 완성되지 않은 젊은 육체의 마력량',
      goal: '제국 멸망의 원흉인 검은 잉크 교단을 막고 서고를 지키는 것',
      firstAppearanceChapterId: 'chap_sample_1',
      status: '생존',
      secret: '회귀의 매개체인 은빛 회중시계는 초대 황제가 남긴 유물이다.',
      colorTag: '#2D5A3D',
      sampleDialogues: [
        '기록은 거짓말을 하지 않습니다. 지우려 한 손길만 남을 뿐이죠.',
        '이번 생에서는 단 한 권의 책도 불길에 내주지 않겠습니다.',
        '감찰관님, 분실된 것은 세 건이 아니라 네 건입니다.',
      ],
      createdAt: now - 12 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'char_serin',
      workId,
      name: '이세린',
      alias: '철의 감찰관',
      age: '26세',
      gender: '여성',
      raceOrJob: '인간 / 황실 감찰국 수석 감찰관',
      appearance: '단정하게 묶은 흑발, 검은 제복 외투, 날카로운 회색 눈동자.',
      personality: '원칙주의자이며 의심이 많지만, 한 번 믿은 동료는 끝까지 지킨다.',
      speechStyle: '간결하고 단호한 어조. 상급자에게는 격식, 하급자에게는 반말.',
      catchphrase: '증거가 없는 추측은 보고서에 올리지 않아.',
      backstory: '몰락한 명문가 출신으로 오직 실력으로 감찰국 수석에 올랐다.',
      abilities: '추리력, 황실 제식 검술, 마력 흔적 감식',
      weaknesses: '정치적 타협을 거부해 궁정 내 적이 많다.',
      goal: '황실 내부에 숨어든 부패 세력과 교단의 내통자를 색출하는 것',
      firstAppearanceChapterId: 'chap_sample_3',
      status: '생존',
      secret: '친오빠가 5년 전 북부 전선에서 교단의 계략으로 실종되었다.',
      colorTag: '#2B2B2B',
      sampleDialogues: [
        '증거가 없는 추측은 보고서에 올리지 않아.',
        '작전이 끝나면 네가 아는 모든 진실을 내게 말해야 해.',
        '평범한 먹물이 아니군. 마력이 섞인 차폐 잉크야.',
      ],
      createdAt: now - 11 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'char_hyunjin',
      workId,
      name: '도현진',
      alias: '서고의 수문장',
      age: '58세',
      gender: '남성',
      raceOrJob: '인간 / 왕립 서고 사서장',
      appearance: '희끗한 수염, 투박한 모직 외투, 오른손에 남은 깊은 검상.',
      personality: '겉으로는 무뚝뚝하지만 제자들을 누구보다 아끼는 스승.',
      speechStyle: '구수하고 투박한 하오체와 반말 혼용.',
      catchphrase: '책도 칼도 결국 사람이 다루는 법이네.',
      backstory: '젊은 시절 북부 전쟁의 영웅이었으나, 은퇴 후 서고의 비밀을 지켜왔다.',
      abilities: '노련한 실전 검술, 봉인고 관리 권한',
      weaknesses: '오래된 전장 부상으로 장시간 전투가 어렵다.',
      goal: '지하 3층의 서약서를 안전하게 다음 세대에 물려주는 것',
      firstAppearanceChapterId: 'chap_sample_1',
      status: '생존',
      secret: '한서진이 전생에서 물려받았던 청명검결의 진짜 전승자.',
      colorTag: '#5C4033',
      sampleDialogues: [
        '네 녀석이 거길 어떻게 알았지? 아직 수습 주제에 발 들이지 마라.',
        '책도 칼도 결국 사람이 다루는 법이네.',
        '묻지는 않겠다. 대신 이 문 안의 기록을 읽고 네 판단을 들려다오.',
      ],
      createdAt: now - 11 * dayMs,
      updatedAt: now - 3 * dayMs,
    },
    {
      id: 'char_muhyeok',
      workId,
      name: '강무혁',
      alias: '북부의 붉은 늑대',
      age: '29세',
      gender: '남성',
      raceOrJob: '인간 / 북부 수비대 특임 전령·용병',
      appearance: '거친 인상, 붉은 머플러, 등 뒤에 멘 두꺼운 대검.',
      personality: '호탕하고 직설적이지만 전장의 직감이 매우 뛰어나다.',
      speechStyle: '거침없는 반말, 농담 섞인 어조.',
      catchphrase: '복잡한 건 모르겠고, 베면 끝나지 않나?',
      backstory: '북부 변경의 균열 지대에서 살아남은 생존자 중 한 명.',
      abilities: '압도적인 완력, 야전 생존술, 대검술',
      weaknesses: '문서 작업이나 복잡한 궁정 음모에 취약하다.',
      goal: '북부 요새의 동료들을 살릴 지원군과 진실을 확보하는 것',
      firstAppearanceChapterId: 'chap_sample_5',
      status: '생존',
      secret: '사실 북부 변경백의 숨겨진 서자다.',
      colorTag: '#8A6D3B',
      sampleDialogues: [
        '호오. 제법이군. 서고 심부름꾼이 쓸 검술은 아닌데.',
        '복잡한 건 모르겠고, 베면 끝나지 않나?',
        '그래서, 함정을 파자는 건가?',
      ],
      createdAt: now - 10 * dayMs,
      updatedAt: now - 4 * dayMs,
    },
    {
      id: 'char_kailen',
      workId,
      name: '카일렌',
      alias: '잉크의 사제',
      age: '미상 (외견 30대 후반)',
      gender: '남성',
      raceOrJob: '인간(?) / 검은 잉크 교단 고위 사제',
      appearance: '창백한 피부, 검은 로브, 손끝이 항상 먹물처럼 검게 물들어 있다.',
      personality: '냉혹하고 오만하며 역사를 조작하는 데 집착한다.',
      speechStyle: '나른하고 조롱 섞인 존댓말.',
      catchphrase: '역사는 잉크를 쥔 자가 다시 쓰는 것입니다.',
      backstory: '과거 왕립 서고에서 파문당한 천재 학자였으나 금기에 손을 댔다.',
      abilities: '차폐 잉크 마법, 기억 조작, 그림자 소환',
      weaknesses: '청명검결의 정화 검기에 극도로 취약하다.',
      goal: '초대 황제의 서약서를 파기하고 제국의 봉인을 푸는 것',
      firstAppearanceChapterId: 'chap_sample_8',
      status: '생존',
      secret: '도현진의 옛 동문이자 서고 파문 사건의 당사자.',
      colorTag: '#7A3E36',
      sampleDialogues: [
        '역사는 잉크를 쥔 자가 다시 쓰는 것입니다.',
        '흥, 종이 벌레들이 무엇을 할 수 있겠느냐.',
        '네놈이 감히 내 이름을 부르다니. 고작 수습 사서 주제에.',
      ],
      createdAt: now - 9 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
  ];

  const relations: CharacterRelation[] = [
    { id: 'rel_1', workId, sourceId: 'char_seojin', targetId: 'char_hyunjin', type: '스승/제자', label: '서고의 스승과 제자' },
    { id: 'rel_2', workId, sourceId: 'char_seojin', targetId: 'char_serin', type: '동료', label: '진실을 쫓는 협력자' },
    { id: 'rel_3', workId, sourceId: 'char_seojin', targetId: 'char_muhyeok', type: '우호', label: '월식 밤의 동맹' },
    { id: 'rel_4', workId, sourceId: 'char_seojin', targetId: 'char_kailen', type: '적대', label: '서고를 노리는 숙적' },
    { id: 'rel_5', workId, sourceId: 'char_hyunjin', targetId: 'char_kailen', type: '적대', label: '파문된 옛 동문' },
    { id: 'rel_6', workId, sourceId: 'char_serin', targetId: 'char_muhyeok', type: '동료', label: '임시 연합' },
  ];

  const worldEntries: WorldEntry[] = [
    {
      id: 'world_1',
      workId,
      category: '지리/장소',
      name: '아르카디아 왕립 서고',
      description: '제국 황도 중심부에 세워진 400년 역사의 대도서관. 지상 5층, 지하 3층으로 이루어져 있으며 지하 3층 봉인고에는 [[초대 황제의 서약서]]가 보관되어 있다.',
      relatedCharacterIds: ['char_seojin', 'char_hyunjin'],
      relatedPlaces: ['황도 아르카디아'],
      relatedChapterIds: ['chap_sample_1', 'chap_sample_7', 'chap_sample_10'],
      tags: ['배경', '서고', '봉인고'],
      createdAt: now - 12 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'world_2',
      workId,
      category: '국가/세력',
      name: '검은 잉크 교단',
      description: '제국의 정통 기록을 지우고 역사를 개변하려는 비밀 결사. [[잿빛 늪]]에서 채취한 특수 유황으로 만든 차폐 잉크를 사용하며, [[북부 대균열]]과 깊은 연관이 있다.',
      relatedCharacterIds: ['char_kailen'],
      relatedPlaces: ['잿빛 늪'],
      relatedChapterIds: ['chap_sample_1', 'chap_sample_4', 'chap_sample_8'],
      tags: ['적대세력', '비밀결사'],
      createdAt: now - 11 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'world_3',
      workId,
      category: '아이템',
      name: '은빛 회중시계',
      description: '한서진이 전생의 마지막 순간 손에 쥐고 있던 고대 유물. 평소에는 초침이 멈춰 있으나, [[초대 황제의 서약서]]와 공명하면 시간을 거슬러 오르는 힘을 발휘한다.',
      relatedCharacterIds: ['char_seojin'],
      relatedPlaces: ['아르카디아 왕립 서고'],
      relatedChapterIds: ['chap_sample_1', 'chap_sample_4', 'chap_sample_10'],
      tags: ['회귀', '유물', '핵심아이템'],
      createdAt: now - 11 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
    {
      id: 'world_4',
      workId,
      category: '스킬/능력',
      name: '청명검결',
      description: '사념과 마기를 정화하는 초대 황실의 비전 검술. 맑은 호흡을 통해 푸른 검기를 이끌어내며, [[검은 잉크 교단]]의 차폐 마법을 무력화한다.',
      relatedCharacterIds: ['char_seojin', 'char_hyunjin'],
      relatedPlaces: [],
      relatedChapterIds: ['chap_sample_2', 'chap_sample_5', 'chap_sample_10'],
      tags: ['검술', '정화'],
      createdAt: now - 10 * dayMs,
      updatedAt: now - 3 * dayMs,
    },
    {
      id: 'world_5',
      workId,
      category: '아이템',
      name: '초대 황제의 서약서',
      description: '[[아르카디아 왕립 서고]] 지하 3층에 봉인된 고대 문서. 제국 건국 당시 맺어진 봉인의 대가와 [[은빛 회중시계]]의 진실이 기록되어 있다.',
      relatedCharacterIds: ['char_hyunjin', 'char_kailen'],
      relatedPlaces: ['아르카디아 왕립 서고'],
      relatedChapterIds: ['chap_sample_7', 'chap_sample_8', 'chap_sample_9'],
      tags: ['봉인', '핵심설정'],
      createdAt: now - 9 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'world_6',
      workId,
      category: '지리/장소',
      name: '잿빛 늪',
      description: '제국 서남쪽 국경의 유황 지대. 독기와 안개가 자욱해 일반인은 접근할 수 없으며, 차폐 잉크의 원료가 채취된다.',
      relatedCharacterIds: ['char_kailen'],
      relatedPlaces: [],
      relatedChapterIds: ['chap_sample_4'],
      tags: ['위험지역', '자원'],
      createdAt: now - 8 * dayMs,
      updatedAt: now - 5 * dayMs,
    },
    {
      id: 'world_7',
      workId,
      category: '사건/연표',
      name: '서고 파문 사건',
      description: '15년 전, 천재 학자 카일렌이 지하 3층 봉인고의 금서를 무단 열람하다 적발되어 파문당한 사건. 이 일로 [[도현진]]과 결별하였다.',
      relatedCharacterIds: ['char_hyunjin', 'char_kailen'],
      relatedPlaces: ['아르카디아 왕립 서고'],
      relatedChapterIds: ['chap_sample_8'],
      tags: ['과거사건', '연표'],
      timelineDate: '제국력 397년',
      timelineOrder: 397,
      createdAt: now - 7 * dayMs,
      updatedAt: now - 4 * dayMs,
    },
    {
      id: 'world_8',
      workId,
      category: '사건/연표',
      name: '북부 대균열',
      description: '제국력 414년 봄, 북부 변경의 봉인이 무너지며 마물이 쏟아져 나온 대재앙. 전생에서 제국 멸망의 직접적인 시발점이 되었다.',
      relatedCharacterIds: ['char_muhyeok', 'char_seojin'],
      relatedPlaces: ['북부 요새'],
      relatedChapterIds: ['chap_sample_2', 'chap_sample_6'],
      tags: ['재앙', '연표', '미래사건'],
      timelineDate: '제국력 414년 (예정)',
      timelineOrder: 414,
      createdAt: now - 6 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
  ];

  const plotCards: PlotCard[] = [
    {
      id: 'plot_1',
      workId,
      title: '서고 화재와 회귀',
      summary: '노년의 한서진이 불타는 서고에서 은빛 회중시계로 60년 전으로 회귀한다.',
      stage: '완료',
      act: '1막',
      priority: '높음',
      linkedChapterId: 'chap_sample_1',
      order: 0,
      createdAt: now - 10 * dayMs,
      updatedAt: now - 8 * dayMs,
    },
    {
      id: 'plot_2',
      workId,
      title: '감찰관 이세린과의 첫 공조',
      summary: '차폐 잉크로 덮인 분실 장부를 통해 교단의 흔적을 처음 포착한다.',
      stage: '완료',
      act: '1막',
      priority: '높음',
      linkedChapterId: 'chap_sample_3',
      order: 1,
      createdAt: now - 9 * dayMs,
      updatedAt: now - 7 * dayMs,
    },
    {
      id: 'plot_3',
      workId,
      title: '월식 밤의 서고 방어전',
      summary: '카일렌의 습격에 대비해 3인이 지하 2층 미로 서가에서 역습을 펼친다.',
      stage: '집필 중',
      act: '1막',
      priority: '높음',
      linkedChapterId: 'chap_sample_10',
      order: 2,
      createdAt: now - 5 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
    {
      id: 'plot_4',
      workId,
      title: '북부 요새 원정과 변경백 대면',
      summary: '강무혁의 안내로 북부 대균열 지대를 직접 조사하고 2막을 연다.',
      stage: '구상',
      act: '2막',
      priority: '보통',
      order: 3,
      createdAt: now - 3 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
  ];

  const foreshadows: Foreshadow[] = [
    {
      id: 'fore_1',
      workId,
      title: '은빛 회중시계 뒷면의 고대 문자',
      description: '초대 황제의 서약서와 연결되는 문장. 시계가 왜 한서진을 선택했는지 밝혀지는 핵심 열쇠.',
      plantedChapterId: 'chap_sample_1',
      plannedPayoffChapterId: 'chap_sample_7',
      resolved: true,
      resolvedChapterId: 'chap_sample_7',
      createdAt: now - 10 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'fore_2',
      workId,
      title: '장부에서 사라진 네 번째 사본',
      description: '세 건이 아니라 네 건이 분실되었다. 네 번째 문서는 북부 대균열의 봉인 해제식과 관련이 있다.',
      plantedChapterId: 'chap_sample_3',
      plannedPayoffChapterId: 'chap_sample_10',
      resolved: false,
      createdAt: now - 8 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'fore_3',
      workId,
      title: '이세린 오빠의 북부 실종',
      description: '5년 전 북부에서 사라진 오빠가 사실 검은 잉크 교단의 포로로 생존해 있다.',
      plantedChapterId: 'chap_sample_6',
      resolved: false,
      createdAt: now - 5 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
  ];

  const ideas: IdeaNote[] = [
    {
      id: 'idea_1',
      workId,
      title: '잉크 냄새로 거짓말을 간파하는 장면',
      content: '황실 연회장에서 귀족의 소매에서 잿빛 늪 유황 냄새를 맡고 내통자를 지목하는 에피소드.',
      tags: ['2막', '추리', '연회'],
      createdAt: now - 4 * dayMs,
      updatedAt: now - 4 * dayMs,
    },
    {
      id: 'idea_2',
      workId,
      title: '청명검결 2식: 묵향참',
      content: '잉크로 만들어진 환상을 단칼에 베어내는 기술. 먹물이 흩어지며 비처럼 떨어지는 시각적 묘사.',
      tags: ['전투', '검술'],
      createdAt: now - 2 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
  ];

  // 최근 14일 집필 통계 샘플
  const sampleDailyChars = [3200, 4800, 5100, 2900, 6200, 5400, 0, 4100, 5300, 5800, 4700, 6100, 5050, 2450];
  const dailyStats: DailyStat[] = sampleDailyChars.map((chars, idx) => {
    const d = new Date(now - (sampleDailyChars.length - 1 - idx) * dayMs);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return {
      date: key,
      charsWritten: chars,
      updatedAt: d.getTime(),
    };
  });

  await db.transaction(
    'rw',
    [
      db.works,
      db.chapters,
      db.characters,
      db.relations,
      db.worldEntries,
      db.plotCards,
      db.foreshadows,
      db.ideas,
      db.dailyStats,
    ],
    async () => {
      await db.works.put(work);
      await db.chapters.bulkPut(chapters);
      await db.characters.bulkPut(characters);
      await db.relations.bulkPut(relations);
      await db.worldEntries.bulkPut(worldEntries);
      await db.plotCards.bulkPut(plotCards);
      await db.foreshadows.bulkPut(foreshadows);
      await db.ideas.bulkPut(ideas);
      await db.dailyStats.bulkPut(dailyStats);
    }
  );

  localStorage.setItem(SEED_FLAG, '1');
}
