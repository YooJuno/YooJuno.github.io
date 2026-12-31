---
title: "PGTT (Phase-Guided Terrain Traversal)"
slug: "phase-guided-terrain-traversal"
date: "2026-11-30"
createdAt: "2026-11-30T16:52:58+09:00"
category: "Control"
tags: [PGTT, Go2, PPO, Elevation Mapping, MuJoCo]
summary: "고도 지도에서 발을 들어 올릴 높이를 정하고, 다리별 보행 위상으로 관절 정책을 학습하는 방법."
---

Phase-Guided Terrain Traversal(PGTT)은 발이 계단의 옆면에 걸리지 않게 **다리마다 발을 들 높이와 타이밍**을 학습한다. 주변 고도 지도로 발 높이의 기준을 만들고, 그 기준에 맞춰 걷는 행동에 보상을 준다. 학습된 정책은 로봇 상태와 지도를 읽어 12개 관절의 목표각을 계산한다.

<figure class="post-figure">

![실물 Unitree Go2가 계단을 오르는 모습](./pgtt-go2.webp)

<figcaption>논문 저자의 실물 Go2 계단 시험. 논문 그림 1.</figcaption>
</figure>

## 지형에 맞춰 발을 드는 방법

1. **위상.** 한 걸음은 지지 구간(stance)과 발을 옮기는 구간(swing)으로 나뉜다. 다리별 위상은 보행 주파수에 맞춰 0부터 2π까지 반복된다. Trot에서는 대각선 두 다리가 같은 위상을 쓰고, 다른 대각선 쌍은 반 주기 뒤에 움직인다.
2. **발 높이.** 로봇 주변 높이 지도를 다리별 영역으로 나눠 각 영역의 최고점과 최저점 차이를 구한다. 높이 차가 7cm이면 그 다리의 발 들기 기준 최고점에 7cm를 더한다. 같은 계단에서도 앞발이 턱을 마주하고 뒷발이 평지에 있으면 기준 높이가 달라진다.
3. **보상.** 발이 공중에 있는 동안 3차 에르미트 스플라인으로 기본 높이에서 최고점까지 올렸다가 다시 내리는 기준을 만든다. 기준 높이에 가까울수록 보상이 커지고, 발이 공중에 있어야 할 때 바닥에 닿으면 감점한다. 곡선은 **학습 보상**에 쓰이고, 실행 중 관절각은 정책에서 직접 나온다. [논문 위상과 보상](https://arxiv.org/html/2510.18348v2#S3.SS5) · [공개 보행 위상 코드](https://github.com/NtagkasAlex/phase_guided_terrain_traversal/blob/9bd133884bbf2eeaa40c82aee534246ccaaf02f8/robots/gait.py#L12-L48)

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![4족 로봇 주변 격자에서 높이를 읽는 위치](./pgtt-heightmap.webp)

<figcaption>로봇 중심의 높이 표본. 논문 그림 3.</figcaption>
</figure>

<figure class="post-figure">

![다리의 기본 자세와 발이 공중에서 그리는 궤적](./pgtt-foot-trajectory.png)

<figcaption>발 높이 계산에 쓰는 엉덩이 관절 좌표와 지면 좌표. 점선은 발이 공중에서 그릴 수 있는 궤적이다. 논문 그림 5.</figcaption>
</figure>

</div>

## 정책 입력과 관절 명령

공개 Go2 구현에서 정책 입력은 **153개 값**이다. 몸체 각속도와 중력 방향으로 자세를 읽고, 관절 상태와 발의 위상으로 각 다리가 어떤 동작을 하고 있는지 파악한다.

| 입력 | 개수 |
| --- | ---: |
| 몸체 각속도, 몸체 좌표계의 중력 방향 | 3 + 3 |
| 관절 각도, 관절 각속도 | 12 + 12 |
| 네 다리의 위상 sin·cos, 보행 주파수 | 8 + 1 |
| 로봇 중심 고도 지도 표본 | 11 × 9 |
| 직전 관절 동작, 목표 전후·좌우·회전 속도 | 12 + 3 |

Actor가 출력한 12개 값은 기본 자세의 관절각에 일정 배율로 더한다. 저수준 PD 제어기는 이 목표각을 추종한다. 학습 중 Critic은 시뮬레이터에서 얻은 몸체의 선속도도 받아 보상을 추정한다. [정책 구조와 학습](https://arxiv.org/html/2510.18348v2#S3.SS4) · [Go2 관측 벡터 코드](https://github.com/NtagkasAlex/phase_guided_terrain_traversal/blob/9bd133884bbf2eeaa40c82aee534246ccaaf02f8/robots/joystick_base.py#L324-L343)

## 학습과 평가

MuJoCo MJX에서 PPO로 학습했다. 생성한 계단의 단 높이는 **1–3 → 1–7 → 1–10 → 1–13cm** 순서로 늘렸다. 선속도와 회전 속도 추종 점수가 모두 0.65 이상이고 보상이 안정되면 다음 단계로 넘어갔다. 질량과 마찰, 관절 제어 특성, 센서 오차를 무작위로 바꿔 실물과의 차이도 반영했다. [논문 커리큘럼](https://arxiv.org/html/2510.18348v2#S4.SS3)

<figure class="post-figure">

![지형 커리큘럼, 높이 지도, 발 궤적 보상과 관절 제어 구성](./pgtt-architecture.png)

<figcaption>지형과 발 궤적을 반영한 정책 학습 구조. 논문 그림 4.</figcaption>
</figure>

시뮬레이션에서 2–9cm 장애물을 통과한 성공률의 중앙값은 **PGTT 84.8%, Wild 75.6%, MassLoco 70.2%** 순이었다. 7cm 계단에서는 전체 보상을 사용했을 때 83.4%, 발 높이 보상을 뺐을 때 75.5%, 공중 접촉 감점을 뺐을 때 82.6%였다. 수치는 학습 시드 5개의 중앙값이다. 성공률은 넘어짐 등으로 조기 종료되지 않은 시행의 비율이다. [장애물 비교](https://arxiv.org/html/2510.18348v2#S4.T2) · [보상 제거 실험](https://arxiv.org/html/2510.18348v2#S4.T3)

<figure class="post-figure">

![계단을 오르는 Go2, 장애물을 건너는 Go2, 계단 위의 ANYmal C](./pgtt-simulation.png)

<figcaption>왼쪽부터 Go2 계단 보행, Go2 장애물 통과, ANYmal C 계단 보행. 논문 그림 2.</figcaption>
</figure>

## 실물 Go2

저자의 실물 구성은 L1 LiDAR와 IMU를 Point-LIO로 융합하고, 오도메트리와 변환된 점군으로 [고도 지도](/blog/elevation-mapping-cupy/)를 만든다. 신뢰할 수 있는 셀로 둘러싸인 작은 빈칸만 주변 높이의 중앙값으로 채운다. 로봇 중심 **1.1 × 0.9m** 영역에서 11×9개 높이를 뽑아 50Hz로 실행하는 정책에 전달한다. 저자는 Go2로 계단과 장애물 보행을 시연했다. 실물 평가 속도는 L1 LiDAR의 점군 밀도 제약으로 최대 0.4m/s였다. ANYmal C 결과는 예비 시뮬레이션에서 보고했다. [실물 구성과 시험](https://arxiv.org/html/2510.18348v2#S4.SS7) · [논문의 한계](https://arxiv.org/html/2510.18348v2#S5)

<figure class="post-figure">

![Go2 주행 장면과 하단의 고도 격자 및 오도메트리 시각화](./pgtt-real-mapping.png)

<figcaption>Go2 실물 실험의 고도 격자(왼쪽 아래)와 오도메트리(오른쪽 아래). 논문 그림 9.</figcaption>
</figure>

층간 이동 프로젝트에서는 Go2 계단 보행 후보로 PGTT를 검토했다. 고도 지도 연동 후 11×9 높이 표본의 축과 배열을 맞추고, 계단 높이별로 공개 정책을 비교하는 계획이었다. 공개 저장소에는 논문의 단계에 대응하는 level03·07·10·13과 추가 level17·20 체크포인트가 있다. 체크포인트의 레벨은 학습 지형 설정을 가리킨다. [공개 체크포인트](https://github.com/NtagkasAlex/phase_guided_terrain_traversal/tree/9bd133884bbf2eeaa40c82aee534246ccaaf02f8/policies)

그림 출처는 Alexandros Ntagkas, Chairi Kiourt, Konstantinos Chatzilygeroudis의 [PGTT: Phase-Guided Terrain Traversal for Perceptive Legged Locomotion](https://arxiv.org/html/2510.18348v2)이며 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)을 따른다.
