---
title: "NVIDIA Alpamayo의 주행 판단과 궤적 계획"
slug: "nvidia-alpamayo"
date: "2026-12-24"
createdAt: "2026-12-24T15:59:45+09:00"
category: "Planning"
tags:
  - Alpamayo
  - NVIDIA
  - VLA
  - Autonomous Driving
  - AlpaSim
summary: "공사 구간을 예로 Alpamayo가 판단 근거와 주행 궤적을 만드는 과정, 2 Super와 2 Edge의 역할, AlpaSim 평가를 살펴본다."
---

공사 표지판과 라바콘이 앞 차로를 막고 있다. 옆 차로에서는 차가 다가온다. 지금 옆으로 들어갈지, 속도를 줄이고 빈틈을 기다릴지 판단하려면 두 상황을 함께 봐야 한다. 내비게이션에 표시된 경로가 같아도 주변 차량의 움직임에 따라 앞으로 몇 초 동안 달릴 궤적은 달라진다.

**NVIDIA Alpamayo(알파마요)**는 이런 장면에서 주행 궤적과 판단 근거를 함께 생성하도록 설계된 자율주행 [VLA](/blog/vision-language-action/) 모델 계열이다. 앞 장면을 예로 들면 판단 근거에는 ‘주행 차로가 막혀 있고 옆 차로에 차가 접근 중이다’라는 설명이, 궤적에는 ‘지금 차로에서 감속한다’는 판단을 실행할 위치와 방향이 시간 순서대로 담긴다. [NVIDIA Alpamayo 개요][overview]

## 카메라 영상에서 주행 궤적까지

Alpamayo는 여러 카메라가 찍은 최근 영상과 자차가 움직인 기록인 *egomotion*을 함께 읽는다. 지원하는 모델에는 내비게이션 지시도 입력할 수 있다. 같은 공사 구간 영상에서도 자차의 속도와 방향이 다르면 실행 가능한 궤적이 달라진다. [Alpamayo-R1 논문 §3][architecture] · [Alpamayo 2 Super 모델 카드][super]

<figure class="post-figure post-figure--diagram">

![Alpamayo-R1의 멀티카메라 영상·텍스트·자차 움직임 입력과 Cosmos-Reason, 판단 근거·행동·궤적 출력 구조](./alpamayo-r1-architecture.png)

<figcaption>Alpamayo-R1 구조. 아래의 영상·텍스트·자차 움직임이 Cosmos-Reason으로 들어가고, 위쪽에서 판단 근거와 궤적을 생성한다. <a href="https://arxiv.org/html/2511.00088v2#S3.F1">NVIDIA 연구진, 그림 1</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

그림 가운데의 Cosmos-Reason은 영상과 언어를 함께 처리한다. 궤적을 맡는 **Action Expert**는 이 처리 결과를 이용해 연속적인 움직임을 만든다. R1 논문에서는 가속도와 곡률 시퀀스를 생성하고, 차량 운동 모델로 이를 위치와 방향이 들어 있는 궤적으로 바꾼다. 그래서 출력에서 몇 초 뒤 어느 쪽으로 얼마나 이동할지 확인할 수 있다. [R1의 궤적 디코딩][decoder]

## 판단 근거를 학습시키는 방법

‘조심해서 운전한다’라는 문장은 다음 움직임을 구체적으로 알려주기 어렵다. **Chain of Causation(CoC)** 라벨은 판단을 내리는 순간을 정하고, 그 전에 관측한 단서와 뒤이어 취한 행동을 연결한다. 예를 들어 결정 시점까지 확인한 단서가 ‘앞 차로의 공사 구역’과 ‘옆 차로의 접근 차량’이면 두 단서를 ‘차로를 유지하며 감속’한 행동과 묶는다. 그 뒤에야 옆 차가 지나갔다면, 지나가는 모습은 앞선 시점의 판단 근거에서 제외한다. [R1의 CoC 데이터셋 §4][coc]

문장과 궤적을 나란히 놓으면 다시 살펴볼 장면을 찾기 쉽다. 가령 설명에는 옆 차에 양보한다고 되어 있는데 궤적이 그 차 앞으로 들어가면, 설명과 행동이 어긋난 장면이다. 설명에 등장한 차량이 입력 영상에서 실제로 보였는지도 확인할 수 있다. [R1의 추론과 행동 일관성 평가][consistency]

## Alpamayo 2 Super와 2 Edge

| 모델 | 주요 용도 |
| --- | --- |
| [Alpamayo 1][r1] | R1 논문을 구현한 공개 모델. 주행 궤적과 CoC 판단 근거를 함께 출력한다. |
| [Alpamayo 1.5 Nano][nano] | 경로 안내를 반영한 궤적 예측과 주행 장면 질의응답을 지원한다. |
| [Alpamayo 2 Super][super] | 약 340억 파라미터 모델. 궤적 예측과 함께 학습용 판단 근거 자동 라벨링, 모델 평가, 소형 모델 학습에 쓰인다. |
| [Alpamayo 2 Edge][edge] | 차량의 DRIVE AGX Thor에서 실행하도록 설계한 소형 모델. 궤적을 예측하고 필요한 장면에서 판단 근거를 생성한다. |

Super가 만든 판단 근거 라벨은 Edge 학습에도 쓰인다. Edge는 일상적인 장면에서 설명을 생성하는 데 드는 토큰을 줄인다. 매번 새로운 영상을 받아야 하는 차량에서는 모델 크기와 함께 영상 입력부터 궤적 출력까지 걸리는 시간도 중요한 이유다. [NVIDIA의 2 Edge 추론 설명][edge-runtime]

12월 공개된 **2 Edge for robotics**는 이동 로봇용 체크포인트다. 실내에서는 카메라 영상과 이동 지시에서 `(x, y, yaw)` 웨이포인트를 예측하고, 로봇의 모션 컨트롤러가 이를 추종한다. [NVIDIA 로봇 내비게이션 예제][robotics]

## 기록과 폐루프에서 각각 보는 것

**개방 루프(open-loop)**에서는 녹화의 한 시점을 기준으로 모델이 예측한 궤적을 운전자가 실제로 간 궤적과 비교한다. `minADE₆`는 장면마다 후보 여섯 개의 평균 위치 오차 중 가장 작은 값을 고르고, 그 최솟값을 전체 장면에 걸쳐 평균한 지표다. [NAVSIM 글](/blog/navsim-driving-evaluation/)의 ADE도 같은 거리 오차를 쓰므로, 수치를 비교할 때는 후보 수와 예측 시간, 평가 장면을 함께 확인해야 한다.

**폐루프(closed-loop)**에서는 모델이 낸 궤적을 따라 시뮬레이션 속 차량을 움직이고, 그 위치에서 다시 만든 카메라 영상을 다음 입력으로 넣는다. 옆 차로에 늦게 진입해도 녹화에서는 이후 장면이 그대로 재생된다. [AlpaSim][alpasim]에서는 달라진 자차 위치에서 다음 판단을 이어가므로 진입 뒤 다른 차에 너무 가까워지거나 도로를 벗어나는 상황을 관찰할 수 있다.

| NVIDIA 공개 평가 | 1.5 Nano | 2 Super |
| --- | ---: | ---: |
| 개방 루프 1,434개 장면 · 6.4초 `minADE₆` | 0.916 m | 0.911 m |
| AlpaSim 재구성 913개 장면 · 폐루프 종합 점수 | 1.37 ± 0.10 | 1.50 ± 0.13 |

표에서는 2 Super의 위치 오차가 5 mm 작고 폐루프 종합 점수는 0.13 높다. 공사 구간의 행동을 검토한다면 이 점수와 함께 감속을 시작한 시점, 옆 차까지의 최소 간격, 다음 관측을 받은 뒤 궤적이 어떻게 바뀌었는지를 살펴볼 만하다. [NVIDIA 2 Super 평가 표 1][super-eval]

## 모델과 데이터

- [Alpamayo 2 Super 추론 예제][super-eval]에서 같은 장면의 카메라 영상, 판단 근거, 예측 궤적을 확인할 수 있다.
- [Physical AI AV 데이터][data]는 실제 주행 기록을, [AlpaSim][alpasim]은 폐루프 평가 환경을 제공한다. [AlpaGym][alpagym]은 시뮬레이션에서 행동의 결과를 보상으로 삼아 정책을 학습시키는 데 쓴다.

[overview]: https://www.nvidia.com/en-us/solutions/autonomous-vehicles/alpamayo/
[r1]: https://github.com/NVlabs/alpamayo
[architecture]: https://arxiv.org/html/2511.00088v2#S3
[decoder]: https://arxiv.org/html/2511.00088v2#S3.SS2.SSS2
[coc]: https://arxiv.org/html/2511.00088v2#S4
[consistency]: https://arxiv.org/html/2511.00088v2#S6.SS3
[nano]: https://github.com/NVlabs/alpamayo1.5
[super]: https://huggingface.co/nvidia/Alpamayo2-Super
[edge]: https://huggingface.co/nvidia/Alpamayo2-Edge
[edge-runtime]: https://developer.nvidia.com/blog/running-av-reasoning-models-within-onboard-compute-and-latency-limits/
[robotics]: https://developer.nvidia.com/blog/enable-reasoning-based-robotic-navigation-with-nvidia-alpamayo/
[super-eval]: https://developer.nvidia.com/blog/generate-trajectories-reasoning-traces-and-auto-labels-with-nvidia-alpamayo-2-super/
[alpasim]: https://github.com/NVlabs/alpasim
[data]: https://huggingface.co/datasets/nvidia/PhysicalAI-Autonomous-Vehicles
[alpagym]: https://github.com/NVlabs/alpagym
