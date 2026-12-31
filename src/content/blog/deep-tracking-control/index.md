---
title: "DTC (Deep Tracking Control)"
slug: "deep-tracking-control"
date: "2026-11-30"
createdAt: "2026-11-30T16:52:58+09:00"
category: "Control"
tags: [DTC, MPC, Reinforcement Learning, ANYmal, Legged Locomotion]
summary: "지형에서 발 디딤을 계산하는 TAMOLS와 실시간 강화학습 추종기의 결합."
---

징검다리에서는 발을 놓을 자리가 좁다. 발판이 움직이면 착지한 뒤에도 균형을 잡아야 한다. Deep Tracking Control(DTC)은 **발 디딤은 모델로 계획하고, 실제 보행은 강화학습 정책으로 추종하는** 방식이다.

<figure class="post-figure">

![ANYmal이 좁은 보, 계단, 징검다리 등 여러 지형을 지나는 사진](./dtc-terrain.webp)

<figcaption>ANYmal의 여러 지형 보행 시험. 논문 그림 1.</figcaption>
</figure>

## 발 디딤 계획

TAMOLS는 **4cm 격자의 [고도 지도](/blog/elevation-mapping-cupy/)**, 목표 속도, 로봇 상태를 받아 발 디딤점과 몸체 궤적을 함께 계산한다. 논문은 한 주기 0.93초의 고정 트롯을 사용했다. 최적화 계산에서 중요한 결과는 로봇이 어느 발을 어디에 놓을 수 있는지다. 징검다리라면 로봇의 운동 제약을 만족하는 발판 위치를 찾는다. [기준 궤적 최적화](https://arxiv.org/html/2309.15462v2#Sx4.SSx2)

## 추종 정책

추종기는 최적화 결과와 로봇의 최신 관측을 함께 사용한다. 발이 아직 공중에 있다면, 현재 발부터 목표 지점까지 높이를 읽어 중간에 지나갈 돌이나 턱의 위치를 반영할 수 있다.

| 입력 | 들어가는 값 |
| --- | --- |
| 발 디딤 계획 | 네 발의 목표 XY, 착지 시 목표 관절각, 다리별 목표 접촉 상태와 남은 위상 시간 |
| 지형 | 각 발에서 목표 디딤점으로 가는 선을 따라 뽑은 높이 표본 10개씩 |
| 로봇 상태 | 몸체 선속도·각속도, 중력 방향, 관절 위치·속도, 직전 행동, 목표 속도 명령 |

Actor는 관측값 116개를 받아 관절 목표 위치 12개를 출력한다. 저수준 PD 제어기가 목표 위치를 추종한다. 최적화된 몸체 자세는 학습 때 평가에 사용하며, 실행 중 Actor는 발 목표와 현재 몸체 상태를 읽는다. [논문 관측값 표](https://arxiv.org/html/2309.15462v2#Sx6.T2)

<figure class="post-figure">

![궤적 최적화기와 추종 정책이 시뮬레이션 학습과 실물에서 연결되는 도식](./dtc-architecture.webp)

<figcaption>시뮬레이션 학습과 실물 제어 구조. 논문 그림 8.</figcaption>
</figure>

## 학습과 실물 실행

- **학습.** 시뮬레이션에서 Actor가 받는 지형 높이와 상태 관측에 오차를 넣었다. Critic은 실제 접촉력 등 시뮬레이터 내부 상태를 추가로 보고, 계획기는 오차를 넣기 전 지도를 사용한다. 발을 계획 지점에 놓고 몸체 움직임을 추종할수록 보상을 주며, 발 미끄러짐과 급격한 관절 동작에는 비용을 준다.
- **기준 갱신.** 학습 중에는 주로 발이 착지할 때 새 계획을 계산했다. 매 스텝마다 로봇 상태에 맞춰 목표를 옮기면 정책이 기존 목표를 제대로 따라가지 않아도 보상을 받을 수 있기 때문이다. 넘어지거나 외란을 받거나 속도 명령이 바뀌었을 때는 계획을 다시 계산했다.
- **실물 실행.** Actor는 50Hz로 동작한다. 계획기는 별도 스레드에서 더 빠르게 돌았고, 논문의 트롯 설정에서 TAMOLS는 약 400Hz였다. 정책은 그중 최신 해에서 20ms 앞의 값을 읽는다. [학습 방식](https://arxiv.org/html/2309.15462v2#Sx4.SSx7) · [실물 실행](https://arxiv.org/html/2309.15462v2#Sx4.SSx8)

## ANYmal 실험

| 시험 | 논문 결과 |
| --- | --- |
| 평지 발 디딤 정확도 | 전·후진 8개 속도 명령에서 목표 발판과 지지 중 발의 최소 수평 거리 평균 2.3cm |
| 장애물 코스 | 시뮬레이션에서 1m/s로 왕복 |
| 틈과 좁은 보 | 실물에서 폭 0.6m인 틈 네 개를 연달아 건너는 경로와 길이 1.8m의 보를 각각 네 번 통과 |
| 높은 상자 | TAMOLS 조합은 약 40cm까지 안정적이었고, 전체 관절 기하를 고려하는 계획기로 바꾸자 같은 추종 정책으로 48cm 상자를 다섯 번 등반 |

논문의 2.3cm는 평지에서 정의한 추종 오차다. 거친 지형 시뮬레이션에서는 고도 지도에 넣은 높이 오차가 약 10cm를 넘을 때 성공률이 낮아졌다. [정확도와 계획기 교체](https://arxiv.org/html/2309.15462v2#Sx2.SSx2) · [틈과 보 실험](https://arxiv.org/html/2309.15462v2#Sx2.F5) · [지도 오차 실험](https://arxiv.org/html/2309.15462v2#Sx2.SSx6)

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
