---
title: "NVIDIA Alpamayo"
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
summary: "Alpamayo-R1 논문을 중심으로 카메라 입력, CoC 라벨링, 플로 매칭 궤적 디코딩, 강화학습, AlpaSim 실험을 살펴본다."
updated: "2026-12-24"
---

공사 표지판과 라바콘이 앞 차로를 막고 있다. 옆 차로에서는 차가 다가온다. 지금 옆으로 들어갈지, 속도를 줄이고 빈틈을 기다릴지 판단하려면 두 상황을 함께 봐야 한다. 내비게이션에 표시된 경로가 같아도 주변 차량의 움직임에 따라 앞으로 몇 초 동안 달릴 궤적은 달라진다.

<figure class="post-figure">

![미국 I-95 공사 구간에서 기존 차로 옆으로 굴착기와 공사 차량이 보이는 사진](./i95-work-zone.jpg)

<figcaption>미국 노스캐롤라이나 I-95 공사 구간. 가용 차로가 좁아지는 상황의 참고 사진. <a href="https://commons.wikimedia.org/wiki/File:HWY_2023-04-18_I-95-20.jpg">NCDOTcommunications</a> (<a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>).</figcaption>
</figure>

**NVIDIA Alpamayo(알파마요)** 모델 계열은 이런 장면에서 주행 궤적과 판단 근거를 함께 생성하도록 설계됐다. 앞 상황을 예로 들면 문장에는 ‘차로가 막혀 있고 옆 차로에 차가 접근 중이다’라는 이유가, 궤적에는 감속하며 차로를 유지할 때 차량이 통과할 위치와 방향이 시간 순서대로 담긴다. 이 글은 자율주행 [VLA](/blog/vision-language-action/)의 출발점인 **Alpamayo-R1 논문**을 중심으로, 판단 근거를 학습시키면 실제로 어떤 평가 결과가 달라지는지 살펴본다. 2 Super와 2 Edge는 뒤에서 공개 사양과 함께 다룬다. [R1 논문][paper] · [NVIDIA Alpamayo 개요][overview]

## 카메라 영상에서 주행 궤적까지

카메라의 시야가 다르면 같은 시각에 보이는 단서도 다르다. 넓은 전방 카메라에서는 도로 가장자리와 옆 차로를 보고, 좁은 전방 망원 카메라에서는 멀리 있는 신호나 차를 더 크게 볼 수 있다. 옆 카메라의 프레임은 합류부에서 접근하는 차량을 확인할 때 쓰인다. 아래 사진은 차량에 이런 여러 시야를 확보하기 위해 센서를 배치하는 사례다.

<figure class="post-figure">

![앞 유리 위와 지붕, 차량 양옆에 센서 모듈이 달린 Waymo Jaguar I-Pace](./waymo-camera-platform.jpg)

<figcaption>Waymo Jaguar I-Pace의 전방·측면 센서 모듈과 지붕 센서. <a href="https://commons.wikimedia.org/wiki/File:Waymo_Jaguar_I-Pace_-_Front_Quarter_View_03.jpg">9yz</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

Alpamayo의 입력은 여러 카메라의 최근 영상, 자차가 움직인 기록인 **egomotion**, 지원 구성에서의 경로 안내 텍스트다. 영상과 자차 자세를 같은 기준 시각 `t0`에 맞춘다. 예를 들어 0.1초 전 영상과 0.3초 전 자세를 같은 시점으로 넣으면, 멈춰 있는 물체의 상대 위치가 차량 움직임 때문에 달라져 보일 수 있다. [Alpamayo-R1 논문 §3][architecture] · [공개 R1 데이터 로더][r1-loader]

| 공개 추론 구성 | 카메라 입력 | 시간과 자세 |
| --- | --- | --- |
| R1 기본 로더 | 앞 광각·망원, 좌우 교차 방향 등 4대 × 4장 | 카메라별로 `t0` 앞 0.3초부터 0.1초 간격으로 4장 선택 |
| 2 Edge 주행 궤적 예측 | 앞 광각·망원 각 5장, 나머지 4대 각 3장. 총 22장 | 앞 카메라의 영상은 최대 2초 전까지 사용. 자차 자세는 -1.9초부터 0초까지 0.1초 간격으로 20개 |

R1 논문의 주요 실험 설정에는 전방 카메라 두 대를 사용한 결과가 있다. 공개 로더의 4대 기본값과 비교할 때는 논문의 실험 조건을 함께 확인해야 한다. 2 Edge의 카메라별 시점은 고정된 영상 프레임률을 뜻하지 않는다. 각 이미지의 촬영 시각을 기준 시각과의 차이로 프롬프트에 표시하며, 자세 이력은 기준 시각의 자차 좌표계로 변환한다. [R1 실험 설정][protocol] · [R1 로더][r1-loader] · [2 Edge 모델 카드][edge]

<figure class="post-figure post-figure--diagram">

![Alpamayo-R1의 멀티카메라 영상·텍스트·자차 움직임 입력과 Cosmos-Reason, 판단 근거·행동·궤적 출력 구조](./alpamayo-r1-architecture.png)

<figcaption>Alpamayo-R1 구조. 아래의 영상·텍스트·자차 움직임이 Cosmos-Reason으로 들어가고, 위쪽에서 판단 근거와 궤적을 생성한다. <a href="https://arxiv.org/html/2511.00088v2#S3.F1">NVIDIA 연구진, 그림 1</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

### Action Expert가 가속도와 곡률을 만드는 과정

그림 가운데의 Cosmos-Reason은 영상과 언어를 함께 처리한다. 이때 어텐션이 계산한 키와 값을 보관하는 **KV 캐시**에는 관측과 생성한 판단 근거의 문맥이 들어 있다. 추론에서 Action Expert는 이 캐시와 잡음이 섞인 제어 시퀀스를 입력받아, 어느 방향으로 시퀀스를 수정할지 예측한다. **플로 매칭(flow matching)** 학습은 시연 제어값과 잡음 사이에서 이 방향을 맞추고, 추론에서는 그 방향을 여러 번 적용해 연속적인 제어값을 만든다. [R1 §5.1과 식 6–8][action-training]

이 시퀀스의 각 시점에는 종방향 가속도 `a`와 경로 곡률 `κ`가 있다. R1은 이를 차량 운동 모델에 넣는다. 간격을 `Δt`라고 하면 속도는 `v_next = v + a × Δt`, 방향은 `yaw_next = yaw + v × κ × Δt`로 갱신한다. 현재 방향과 평균 속도를 이용해 다음 위치를 이어 찍는다. 가령 속도 10 m/s에서 가속도 −2 m/s²를 0.1초 적용하면 다음 속도는 9.8 m/s다. 감속이 이어지는 궤적이라면 시간 간격이 같은 위치점 사이의 거리도 줄어든다. [R1의 차량 운동 모델과 식 5][decoder]

공개 2 Edge API는 현재 위치를 기준으로 **0.1초부터 6.4초까지 64개** 위치와 회전을 반환한다. 이 0.1초는 궤적의 샘플 간격이다. 차량에서 새 장면을 받아 다시 추론하는 주기는 카메라와 가속기, 실행 스케줄에 따라 따로 정해진다. 플로 매칭 갱신 횟수도 궤적점 64개와는 독립적으로 설정한다. [2 Edge 입출력 및 샘플링 사양][edge]

## 판단 근거를 학습시키는 방법

‘조심해서 운전한다’라는 문장으로는 차량이 감속했는지, 차로를 바꿨는지 알기 어렵다. R1의 **Chain of Causation(CoC)** 라벨은 판단을 내린 시점을 먼저 고르고, 그때 보인 요인과 실제 주행 결정을 연결한다. 공사 구역과 접근 차량이 감속을 일으켰다면 두 요소를 설명에 남긴다. 맑은 날씨처럼 해당 감속 결정과 관계없는 배경은 생략한다. [R1의 CoC 라벨 정의][coc]

<figure class="post-figure">

![카메라 이미지와 함께 보행자·가림·합류·끼어들기 등 여섯 상황의 주행 근거를 보여주는 논문 그림](./r1-coc-examples.webp)

<figcaption>CoC 라벨 사례. 오른쪽 아래에서는 끼어드는 차량을 양보의 근거로, 왼쪽 아래에서는 시야가 가려진 상태를 차로 유지의 근거로 표시했다. <a href="https://arxiv.org/html/2511.00088v2#S4.F4">NVIDIA 연구진, 그림 4</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, WebP 변환).</figcaption>
</figure>

자동 라벨링에서는 주행 기록의 가속·감속이나 조향 변화에서 판단 시점을 찾는다. 논문의 자동 라벨링 설정은 **이전 2초**의 영상에서 당시 볼 수 있었던 단서를 찾고, **이후 6초**의 영상과 실제 이동 기록으로 어떤 행동이 이어졌는지 분류한다. 두 구간의 역할을 지켜야, 뒤늦게 차로에 들어온 차량이 감속 전부터 보였던 것처럼 라벨에 섞이는 문제를 줄일 수 있다. 연구진은 이런 구조의 CoC 클립 약 70만 개를 구축했다고 보고했다. [R1의 자동 라벨링 §4.3.2][autolabel] · [데이터 규모 §6.1][protocol]

### 행동 사전학습, 지도 미세조정, 강화학습

<figure class="post-figure post-figure--diagram">

![Cosmos-Reason에서 출발해 주행 데이터 사전학습, 판단 근거 지도 미세조정, 강화학습을 이어가는 과정](./r1-training-pipeline.webp)

<figcaption>R1의 학습 흐름. 주행 궤적을 생성하는 능력을 먼저 학습시키고, 판단 근거 지도학습과 강화학습을 이어서 적용한다. <a href="https://arxiv.org/html/2511.00088v2#S5.F5">NVIDIA 연구진, 그림 5</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, WebP 변환).</figcaption>
</figure>

| 학습 단계 | 학습 신호와 목적 |
| --- | --- |
| 행동 사전학습 | 64시점의 가속도·곡률을 양자화해 궤적 하나를 행동 토큰 128개로 표현한다. VLM이 관측 다음에 어떤 행동이 올지 학습하고, Action Expert에는 연속 제어값을 생성하는 플로 매칭 손실을 적용한다. |
| 지도 미세조정(SFT) | 실제 주행 궤적과 쌍을 이루는 CoC 문장을 사용한다. 판단 근거 토큰과 행동 토큰에 교차 엔트로피 손실을 적용한다. |
| 강화학습 후학습(RL) | 여러 후보를 생성하고, 근거의 품질, 문장이 말한 행동과 궤적의 일치 여부, 궤적 품질을 점수로 매겨 정책을 갱신한다. 궤적 점수에는 시연과의 차이, 충돌, 가속도가 급변하는 정도가 반영된다. |

훈련에서는 이렇게 이산 행동 토큰을 활용하고, 공개 추론 경로에서는 Action Expert가 연속 제어 시퀀스를 디코딩한다. 강화학습에서 문장과 궤적의 일치를 평가하는 이유도 구체적이다. ‘앞 차량에 양보한다’고 설명하면서 예측 궤적은 앞으로 파고드는 경우, 설명이 자연스러워도 행동 일치 점수에서는 감점된다. [R1 학습 전략 §5][training]

<figure class="post-figure">

![공사 구간과 횡단보도 장면에서 R1의 후학습 전후 판단 근거를 비교한 카메라 프레임](./r1-reasoning-post-training.webp)

<figcaption>왼쪽 공사 장면에서 SFT 모델은 일반 차로 주행으로 설명했고, 후학습 모델은 공사 구조물과 그에 따른 우측 이동을 언급했다. 연구진이 제시한 정성 비교 사례다. <a href="https://arxiv.org/html/2511.00088v2#S6.F10">NVIDIA 연구진, 그림 10</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, WebP 변환).</figcaption>
</figure>

논문 §6.3의 후학습 분석은 **0.5B 연구 모델**에서 진행됐다. 그 조건에서 추론 보상을 넣었을 때 가능도가 가장 높은 후보의 평균 근거 점수가 3.1에서 4.5로 올랐다. 위 사진은 점수가 오른 모델이 공사 구조물을 판단에 반영한 예를 보여준다. 배포된 체크포인트를 평가하려면 같은 방법으로 실제 입력 프레임, 생성한 근거, 궤적을 함께 기록해야 한다. [R1의 추론과 행동 일관성 평가][consistency]

## R1 논문에서 CoC의 효과를 비교한 실험

논문은 같은 CoC 데이터에서 **궤적만 학습**, **짧은 행동명과 궤적 학습**, **관측 근거와 행동을 연결한 CoC 문장과 궤적 학습**을 비교한다. 아래는 경로 안내를 준 0.5B 모델이 어려운 장면에서 받은 결과다. 행동명은 양보나 차로 변경처럼 무엇을 하는지 짧게 표시하고, CoC 문장은 그 행동을 왜 골랐는지까지 담는다. [R1 논문 표 7][hard-results]

| 학습 신호 | 3초 `minADE₆` | 6.4초 `minADE₆` |
| --- | ---: | ---: |
| 궤적 | 0.315 m | 0.994 m |
| 행동명 + 궤적 | 0.301 m | 0.928 m |
| CoC + 궤적 | 0.290 m | 0.868 m |

`minADE₆`는 예측 후보 여섯 개 각각의 시점별 위치 오차를 평균하고, 그중 최솟값을 장면별로 고른 뒤 전체 장면에서 평균한다. CoC를 쓴 모델의 6.4초 오차는 궤적만 학습했을 때보다 약 **12.7%** 낮다. 한편 경로 안내가 없는 일반 CoC 시험 세트의 0.5B 비교에서는 0.971 m에서 0.955 m로, 약 **1.6%** 차이다. 표 6과 7은 시험 장면과 경로 안내 조건이 달라서 이 차이를 각 조건의 결과로 읽어야 한다. 또 `minADE₆`에는 기준 궤적을 보고 여섯 후보 중 가장 가까운 것을 고르는 단계가 있으므로, 실행할 후보를 고르는 능력은 별도의 평가 대상이다. [R1 논문 표 6·7 및 지표 정의][protocol] · [NAVSIM의 ADE 예제](/blog/navsim-driving-evaluation/)

### 디코더를 바꾼 비교

연구진은 모델 크기와 학습 데이터를 맞추고 **궤적 토큰을 순차 생성하는 모델**과 **차량 운동 모델을 적용한 플로 매칭 디코더**를 비교했다. 논문 표 12에서 6.4초 `minADE₆`는 0.6811 m에서 0.6440 m로 낮아졌고, 가속도가 정한 안락 범위에 들어온 궤적 비율은 44.05%에서 97.38%로 올랐다. 이 비교는 디코딩 알고리즘과 제어값 표현을 함께 바꾼 실험이다. 관찰한 차이는 두 설계를 결합한 효과로 볼 수 있다. [R1의 디코더 비교 §6.6][decoder-ablation]

## Alpamayo 2 Super와 2 Edge

| 모델 | 주요 용도 |
| --- | --- |
| [Alpamayo 1][r1] | R1 논문을 구현한 공개 모델. 주행 궤적과 CoC 판단 근거를 함께 출력한다. |
| [Alpamayo 1.5 Nano][nano] | 경로 안내를 반영한 궤적 예측과 주행 장면 질의응답을 지원한다. |
| [Alpamayo 2 Super][super] | 약 340억 파라미터 모델. 궤적 예측과 함께 학습용 판단 근거 자동 라벨링, 모델 평가, 소형 모델 학습에 쓰인다. |
| [Alpamayo 2 Edge][edge] | 차량의 DRIVE AGX Thor에서 실행하도록 설계한 소형 모델. 궤적을 예측하고 필요한 장면에서 판단 근거를 생성한다. |

Super가 만든 판단 근거 라벨은 Edge 학습에도 쓰인다. Edge는 복잡한 장면에서 판단 근거를 생성하고 일상적인 장면에서는 설명에 드는 토큰을 줄이는 적응형 추론을 사용한다. NVIDIA가 공개한 DRIVE AGX Thor 최적화 구성에서 영상 입력부터 궤적 출력까지는 **160–190 ms**가 걸렸다. TensorRT와 추론 가속을 적용한 구성의 수치이며, 생성하는 근거의 길이에 따라 달라진다. [NVIDIA의 2 Edge 추론 설명][edge-runtime]

12월 공개된 **2 Edge for robotics**는 이동 로봇용 체크포인트다. 실내에서는 카메라 영상과 이동 지시에서 `(x, y, yaw)` 웨이포인트를 예측하고, 로봇의 모션 컨트롤러가 이를 추종한다. [NVIDIA 로봇 내비게이션 예제][robotics]

## 기록과 폐루프에서 각각 보는 것

**개방 루프(open-loop)** 평가에서는 녹화의 한 시점에서 예측을 수행하고 기록된 미래와 대조한다. **폐루프(closed-loop)** 평가에서는 모델이 낸 궤적을 시뮬레이션 속 차량에 적용하고, 바뀐 위치에서 관측한 영상으로 다시 계획을 세운다. 첫 계획에서 조금 일찍 차로를 바꿨다면 다음 프레임의 차량 간격과 시야도 달라지고, 이후 판단이 그 영향을 받는다. [AlpaSim 실행 구조][alpasim-design]

<figure class="post-figure">

![AlpaSim 교차로와 공사 구간의 네 시점에서 주행 영상과 평면 궤적을 나란히 보여주는 캡처](./r1-alpasim-scenes.webp)

<figcaption>AlpaSim 폐루프 실행. 위는 교차로, 아래는 공사 구간이다. 각 시점의 영상과 평면 궤적을 비교하면 감속하고 다시 움직이는 구간이 드러난다. <a href="https://arxiv.org/html/2511.00088v2#S6.F9">NVIDIA 연구진, 그림 9</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, WebP 변환).</figcaption>
</figure>

R1 논문의 AlpaSim 설정은 실제 주행 기록에서 장면을 [3D Gaussian Splatting](/blog/gaussian-splatting/)으로 재구성한다. 궤적을 따라가는 MPC와 차량 동역학 모델이 자차 위치를 바꾸고, 렌더러가 그 시점의 카메라 영상을 다시 만든다. 이 실험에서 주변 차량과 보행자는 기록된 경로를 따랐다. 또한 렌더링 오류를 줄이기 위해 원래 궤적에서 자차가 4 m 넘게 벗어난 사건은 집계에서 제외했다. 따라서 결과의 적용 범위는 이처럼 재구성·기록 재생·제외 조건이 정해진 평가 환경이다. [R1의 폐루프 설정 §6.1][protocol]

| R1 논문 · 20초짜리 어려운 장면 75개 | 궤적만 학습 | Alpamayo-R1 |
| --- | ---: | ---: |
| 모든 근접 사건 발생률 | 17.0 ± 3.0% | 11.0 ± 2.0% |
| 도로 이탈률 | 3.0 ± 2.0% | 4.0 ± 3.0% |
| AlpaSim 점수 · 모든 사건 기준 | 0.38 ± 0.04 | 0.50 ± 0.08 |

논문이 보고한 근접 사건의 약 **35% 감소**는 17%에서 11%로 줄어든 값을 기준으로 한 상대 변화다. 절대 변화는 6%p다. 도로 이탈률은 표의 중심값에서 1%p 높았고, 표에 제시된 변동 폭도 함께 봐야 한다. 근접 사건과 도로 이탈을 따로 보면 어떤 행동이 개선됐는지 더 정확히 논의할 수 있다. [R1 논문 표 8][closed-r1]

| 2 Super 공개 평가 · 2026년 8월 | 1.5 Nano | 2 Super |
| --- | ---: | ---: |
| 개방 루프 1,434개 장면 · 6.4초 `minADE₆` | 0.916 m | 0.911 m |
| AlpaSim 재구성 913개 장면 · 폐루프 종합 점수 | 1.37 ± 0.10 | 1.50 ± 0.13 |

2 Super의 평가에서는 기록과의 위치 오차가 5 mm 작고 폐루프 종합 점수는 0.13 높았다. 이 표는 위 R1 논문의 75개 장면과 다른 시험 집합을 사용한다. 2 Edge 모델 카드는 875개 장면에서 도로 이탈이나 자차 과실 충돌 사이에 주행한 거리를 **15.15 ± 0.04 km**로 보고했다. 서로 비교할 때는 **장면 집합, 예측 길이, 사고·근접 사건의 정의**부터 맞춰야 한다. [NVIDIA 2 Super 평가 표 1][super-eval] · [2 Edge 모델 카드][edge]

## 실차 시험과 추론 지연

<figure class="post-figure">

![Alpamayo-R1 실차에서 빨간 신호를 보고 감속하고 정차한 뒤 교차로를 통과하는 세 화면](./r1-road-test.webp)

<figcaption>R1 개발진이 공개한 교차로 실차 시험. 차량이 신호를 보고 감속하고, 정차했다가 다시 움직이는 세 시점이 담겼다. <a href="https://arxiv.org/html/2511.00088v2#S6.F14">NVIDIA 연구진, 그림 14</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, WebP 변환).</figcaption>
</figure>

R1 논문의 RTX 6000 Pro Blackwell 벤치마크에서는 영상 인코더 3.43 ms, Transformer의 입력 처리 16.54 ms, **근거 40토큰 생성 70 ms**, 플로 매칭 5스텝의 궤적 디코딩 8.75 ms로 총 약 99 ms가 걸렸다. 같은 표에서 궤적을 토큰으로 순차 생성하는 설정의 디코딩은 222 ms였다. 이 실험에서는 연속 디코딩으로 궤적을 빠르게 만든 뒤에도 근거 생성이 가장 큰 지연 항목으로 남는다. 2 Edge가 장면에 따라 근거 생성량을 줄이는 설계를 채택한 배경을 이 수치로 이해할 수 있다. [R1 추론 시간 표 14][road-test] · [2 Edge 최적화][edge-runtime]

실차 사진은 붉은 신호에서 멈추고 움직임을 재개한 사례를 보여준다. 도입 단계에서 주행 성능을 평가하려면 운행 조건별 반복 시험이 필요하다. 특히 공사 구간처럼 영상과 제어 사이의 시간 차가 중요한 장면에서는 카메라 촬영 시각, 실제 추론 종료 시각, 선택한 후보 궤적, 제어기의 추종 오차를 같은 타임라인에 놓으면 지연 문제와 판단 문제를 구분하기 쉽다. [R1의 실차 시험 §6.8][road-test]

## 모델과 데이터

- [Alpamayo 2 Super 추론 예제][super-eval]에서 같은 장면의 카메라 영상, 판단 근거, 예측 궤적을 확인할 수 있다.
- [Physical AI AV 데이터][data]는 실제 주행 기록을, [AlpaSim][alpasim]은 폐루프 평가 환경을 제공한다. [AlpaGym][alpagym]은 시뮬레이션에서 행동의 결과를 보상으로 삼아 정책을 학습시키는 데 쓴다.

[overview]: https://www.nvidia.com/en-us/solutions/autonomous-vehicles/alpamayo/
[paper]: https://arxiv.org/abs/2511.00088
[r1]: https://github.com/NVlabs/alpamayo
[r1-loader]: https://github.com/NVlabs/alpamayo/blob/main/src/alpamayo_r1/load_physical_aiavdataset.py
[architecture]: https://arxiv.org/html/2511.00088v2#S3
[decoder]: https://arxiv.org/html/2511.00088v2#S3.SS2.SSS2
[decoder-ablation]: https://arxiv.org/html/2511.00088v2#S6.SS6
[action-training]: https://arxiv.org/html/2511.00088v2#S5.SS1
[coc]: https://arxiv.org/html/2511.00088v2#S4
[autolabel]: https://arxiv.org/html/2511.00088v2#S4.SS3.SSS2
[training]: https://arxiv.org/html/2511.00088v2#S5
[protocol]: https://arxiv.org/html/2511.00088v2#S6.SS1
[hard-results]: https://arxiv.org/html/2511.00088v2#S6.T7
[closed-r1]: https://arxiv.org/html/2511.00088v2#S6.T8
[consistency]: https://arxiv.org/html/2511.00088v2#S6.SS3
[road-test]: https://arxiv.org/html/2511.00088v2#S6.SS8
[nano]: https://github.com/NVlabs/alpamayo1.5
[super]: https://huggingface.co/nvidia/Alpamayo2-Super
[edge]: https://huggingface.co/nvidia/Alpamayo2-Edge
[edge-runtime]: https://developer.nvidia.com/blog/running-av-reasoning-models-within-onboard-compute-and-latency-limits/
[robotics]: https://developer.nvidia.com/blog/enable-reasoning-based-robotic-navigation-with-nvidia-alpamayo/
[super-eval]: https://developer.nvidia.com/blog/generate-trajectories-reasoning-traces-and-auto-labels-with-nvidia-alpamayo-2-super/
[alpasim]: https://github.com/NVlabs/alpasim
[alpasim-design]: https://github.com/NVlabs/alpasim/blob/main/docs/TUTORIAL.md#architecture-of-alpasim
[data]: https://huggingface.co/datasets/nvidia/PhysicalAI-Autonomous-Vehicles
[alpagym]: https://github.com/NVlabs/alpagym
