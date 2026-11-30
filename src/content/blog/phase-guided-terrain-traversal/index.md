---
title: "Phase-Guided Terrain Traversal"
slug: "phase-guided-terrain-traversal"
date: "2026-11-30"
category: "Control"
tags: [PGTT, Go2, PPO, Elevation Mapping, MuJoCo]
summary: "고도 지도와 다리별 보행 위상을 사용하는 Go2 보행 정책."
---

Phase-Guided Terrain Traversal(PGTT)은 **주변 지형의 높이와 다리별 보행 위상**을 읽어 관절 동작을 정한다. 지도는 계단이나 턱의 높이를, 위상은 발이 지금 지면을 딛는지 공중에서 이동하는지를 알려준다.

<figure class="post-figure">

![실물 Unitree Go2가 계단을 오르는 모습](./pgtt-go2.webp)

<figcaption>논문 저자의 실물 Go2 계단 시험. 논문 그림 1.</figcaption>
</figure>

## 지도와 보행 위상

실물 Go2 구성에서는 L1 LiDAR와 IMU로 Point-LIO 오도메트리를 구해 [고도 지도](/blog/elevation-mapping-cupy/)를 갱신한다. 검토한 Go2 설정은 로봇 중심 **11×9 높이 표본**과 각 다리 위상의 sin·cos, 몸체·관절 상태, 속도 명령을 읽는다. 정책 출력 12개는 각 관절의 목표에 적용된다. [공개 구현과 실물 구성](https://github.com/NtagkasAlex/phase_guided_terrain_traversal)

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![4족 로봇 주변 격자에서 높이를 읽는 위치](./pgtt-heightmap.webp)

<figcaption>로봇 중심의 높이 표본. 논문 그림 3.</figcaption>
</figure>

<figure class="post-figure">

![다리의 기본 자세와 발이 공중에서 그리는 궤적](./pgtt-foot-trajectory.png)

<figcaption>발을 들어 옮기는 구간의 기준 궤적. 논문 그림 5.</figcaption>
</figure>

</div>

## 학습과 실험

PPO로 지형 난이도를 높여가며 보행을 학습한다. 주변 높이 차에 맞춰 발을 들어 올릴 높이를 정하고, 에르미트 스플라인으로 만든 기준 궤적에서 크게 벗어나거나 발이 일찍 지면에 닿으면 보상을 줄인다. [논문 학습 구조](https://arxiv.org/html/2510.18348v2)

<figure class="post-figure">

![지형 커리큘럼, 높이 지도, 발 궤적 보상과 관절 제어 구성](./pgtt-architecture.png)

<figcaption>지형과 발 궤적을 반영한 정책 학습 구조. 논문 그림 4.</figcaption>
</figure>

논문은 MuJoCo에서 Go2와 ANYmal C를 평가했고, 실물 Go2로 계단을 오르는 장면도 공개했다. 층간 이동 프로젝트에서는 계단 보행에 적용할 제어 후보로 이 구조를 검토했다.

<figure class="post-figure">

![계단을 오르는 Go2, 장애물을 건너는 Go2, 계단 위의 ANYmal C](./pgtt-simulation.png)

<figcaption>왼쪽부터 Go2 계단 보행, Go2 장애물 통과, ANYmal C 계단 보행. 논문 그림 2.</figcaption>
</figure>

그림 출처는 Alexandros Ntagkas, Chairi Kiourt, Konstantinos Chatzilygeroudis의 [PGTT: Phase-Guided Terrain Traversal for Perceptive Legged Locomotion](https://arxiv.org/html/2510.18348v2)이며 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)을 따른다.
