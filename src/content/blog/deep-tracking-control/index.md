---
title: "Deep Tracking Control"
slug: "deep-tracking-control"
date: "2026-11-30"
category: "Control"
tags: [DTC, MPC, Reinforcement Learning, ANYmal, Legged Locomotion]
summary: "모델이 계획한 발 디딤 위치를 강화학습 정책으로 추종하는 4족 보행 제어."
---

징검다리에서는 발을 놓을 자리가 좁다. 발판이 움직이면 착지한 뒤에도 균형을 잡아야 한다. Deep Tracking Control(DTC)은 **발 디딤은 모델로 계획하고, 실제 보행은 강화학습 정책으로 추종하는** 방식이다.

<figure class="post-figure">

![ANYmal이 좁은 보, 계단, 징검다리 등 여러 지형을 지나는 사진](./dtc-terrain.webp)

<figcaption>ANYmal의 여러 지형 보행 시험. 논문 그림 1.</figcaption>
</figure>

## 발 디딤 계획과 추종

1. **계획.** 궤적 최적화기 TAMOLS가 [고도 지도](/blog/elevation-mapping-cupy/)에서 발을 놓을 위치를 계산한다. 실행 중에는 새 관측을 반영해 계획을 반복 갱신한다.
2. **추종.** 정책은 목표 발 위치와 현재 발에서 목표까지의 높이 표본, 관절·몸체 상태를 읽고 관절 목표 위치를 출력한다.
3. **학습.** 시뮬레이션에서 지도 높이 오차를 경험하며 발이 예상과 다르게 닿았을 때도 관절과 몸체 감각을 이용해 균형을 잡도록 학습한다. [논문 제어 구조](https://arxiv.org/html/2309.15462v2#S4)

<figure class="post-figure">

![궤적 최적화기와 추종 정책이 시뮬레이션 학습과 실물에서 연결되는 도식](./dtc-architecture.webp)

<figcaption>시뮬레이션 학습과 실물 제어 구조. 논문 그림 8.</figcaption>
</figure>

## ANYmal 실험

논문 저자의 ANYmal은 시뮬레이션 장애물 코스를 **1m/s**로 통과했다. 실물에서는 폭 **0.6m**인 틈 네 개를 연달아 건너는 경로와 길이 **1.8m**의 보를 각각 네 번 통과했다. [논문 실험 결과](https://arxiv.org/html/2309.15462v2#S2)

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![ANYmal이 높이가 다른 징검다리와 움직이는 나무 발판을 밟는 장면](./dtc-stepping-stones.webp)

<figcaption>높이가 다른 징검다리와 고정되지 않은 발판. 논문 그림 6.</figcaption>
</figure>

<figure class="post-figure">

![ANYmal이 흔들리는 발판, 미끄러운 지면과 센서로 관측하지 못한 계단을 지나는 장면](./dtc-robustness.webp)

<figcaption>움직이는 발판, 미끄러운 지면, 센서로 관측하지 못한 계단. 논문 그림 2.</figcaption>
</figure>

</div>

층간 이동 프로젝트에서는 DTC를 제어 후보로 검토했다. 프로젝트의 보행 학습은 공개 Go2 예제로 진행했다. Isaac Lab에서는 GPU 제약으로 학습을 지속하기 어려웠고, MuJoCo에서는 약 6시간 학습한 뒤에도 안정적인 기본 보행을 얻기 어려웠다. [Go2 MuJoCo 예제](https://github.com/darshmenon/quadruped-dog-rl)

그림 출처는 Fabian Jenelten, Junzhe He, Farbod Farshidian, Marco Hutter의 [DTC: Deep Tracking Control](https://arxiv.org/html/2309.15462v2)이며 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)을 따른다.
