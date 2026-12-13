# 출장 일정 리소스 안내

| 파일 | 용도 |
|---|---|
| schedule-reference.png | 확정한 시안 1 전체 참고 이미지 |
| assets/schedule-background.png | 화면 전체에 깔리는 책상 배경 |
| assets/weekly-ledger.png | 주간 장부의 클립과 빈 종이 |
| assets/edit-parchment.png | 요일 편집 패널의 빈 종이 |
| assets/button-default.png | 저장·확정 등 일반 버튼 바탕 |
| assets/button-selected.png | 선택 버튼 또는 탭의 강조 바탕 |
| assets/button-back.png | 화살표가 들어간 뒤로 가기 버튼 |
| assets/weekday-tab.png | 월~금 글자를 얹는 빈 종이 탭 |

책상 배경은 불투명 9:16 이미지이며 나머지 에셋은 투명 PNG다. 그림을 다시 만들고 낱장으로 분리해 원본 시안과 일부 질감 및 비율 차이가 있다. 회색 비활성·포커스·행 선택 테두리는 CSS로 표현한다. 버튼 두 종은 같은 캔버스 크기이며, 버튼 외곽 투명 여백을 고려해 클릭 영역과 그림 표시 영역을 따로 잡을 수 있다.

장부 종이가 세로로 길어지면 종이 중앙을 늘리고 클립이 있는 상단 구간은 비율을 유지한다. 지역 그림은 기존 저장소의 assets/particle/map1.png~map5.png를 사용한다. 확정 시안에서 보이는 날짜·지역명·재화·행동력·버튼 문구는 라이브 UI로 올린다.
