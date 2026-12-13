---
title: "NAVSIM"
slug: "navsim-driving-evaluation"
date: "2026-12-13"
createdAt: "2026-12-13T22:31:29+09:00"
category: "Planning"
tags:
  - NAVSIM
  - End-to-End Driving
  - TransFuser
  - Simulation
summary: "실제 카메라 관측에서 4초 궤적을 예측하고, NAVSIM v1·v2가 주행 행동을 평가하는 과정."
---

NAVSIM은 **실제 주행 데이터로 모델의 미래 궤적과 주행 행동을 평가하는 프레임워크**다. 카메라 등으로 주변을 보고, 앞으로 어떻게 움직일지 계획한 결과를 비교한다. 특정 신경망 하나의 이름은 아니다. [공식 저장소](https://github.com/autonomousvision/navsim)

<figure class="post-figure">

[![실제 주변 카메라 여덟 개와 가운데 위에서 내려다본 장면을 함께 보여주는 NAVSIM 공식 예제 애니메이션](/content/images/blog/navsim-driving-evaluation/surround.webp)](/content/images/blog/navsim-driving-evaluation/surround.webp)

<figcaption>NAVSIM 공식 예제. 주변 카메라와 같은 장면의 BEV를 함께 보여준다. NAVSIM contributors / Motional nuPlan.</figcaption>
</figure>

**관측 → 주행 모델 → 미래 궤적 → 짧은 시뮬레이션 → 점수**

이 글은 입력 데이터부터 궤적과 점수를 읽는 방법까지 살펴본다. v1은 2024년 NAVSIM 논문, v2는 Pseudo-Simulation 논문과 공식 문서를 기준으로 설명한다. 사진은 공식 예제와 OpenScene Mini 기록이며, 개념도는 직접 작성했다.

## NAVSIM이 하는 일

차선이나 물체를 찾는 인지는 주변 상황을 해석하는 단계다. 주행 계획은 그 정보를 바탕으로 내 차의 미래 움직임을 정한다. NAVSIM은 이 **주행 계획을 만드는 에이전트**를 같은 데이터와 평가 조건에서 비교하도록 구성한다.

<figure class="post-figure post-figure--diagram">

[![현재 관측, 주행 에이전트, 짧은 주행 시뮬레이션, 행동 평가를 연결한 흐름도](/content/images/blog/navsim-driving-evaluation/workflow.svg)](/content/images/blog/navsim-driving-evaluation/workflow.svg)

<figcaption>관측을 궤적으로 바꾸고, 짧은 주행을 계산해 평가한다. 개념도.</figcaption>
</figure>

| 구성 | 하는 일 |
| --- | --- |
| 데이터 | 센서 관측, 자차 상태, 지도, 주변 물체 기록 제공 |
| 에이전트 | 사용 가능한 관측으로 미래 궤적 예측 |
| 시뮬레이션 | 제어기로 궤적을 추종할 때의 움직임 계산 |
| 평가기 | 충돌·진행·규칙 준수·승차감을 점수로 계산 |

지도와 주변 물체의 정답이 평가에 필요하더라도, 모든 모델이 그 정보를 입력받는 것은 아니다. 모델이 **추론할 때 보는 정보**와 평가기가 **결과를 채점할 때 쓰는 정보**를 구분해야 한다. [에이전트 인터페이스](https://github.com/autonomousvision/navsim/blob/main/docs/agents.md)

## 입력 데이터

### nuPlan·OpenScene·NAVSIM

nuPlan은 실제 주행 기록을 제공하는 데이터셋이다. OpenScene은 이 기록의 센서와 주석을 2 Hz로 정리한 데이터다. NAVSIM은 그 위에서 장면을 선택하고, 에이전트를 학습·평가하는 코드를 제공한다. **2 Hz는 0.5초마다 한 프레임**이라는 뜻이다. [OpenScene](https://github.com/OpenDriveLab/OpenScene)

데이터를 내려받는 묶음과 벤치마크의 장면 분할도 다르다.

| 구분 | 예 | 의미 |
| --- | --- | --- |
| OpenScene 데이터 묶음 | `mini`, `trainval`, `test` | 내려받을 원본 기록의 범위 |
| NAVSIM 장면 필터 | `navtrain`, `navtest` | 기록에서 학습·평가에 사용할 장면 선택 |
| v2 두 단계 필터 | `navhard_two_stage` | 실제 초기 장면과 준비된 후속 장면의 평가 범위 |

`mini`는 실행을 익히기 위한 작은 데이터 묶음이다. Mini에서 나온 수치를 전체 벤치마크 결과와 같은 것으로 취급하면 안 된다. [분할 정의](https://github.com/autonomousvision/navsim/blob/main/docs/splits.md)

### 실제 카메라 입력

모델마다 사용하는 센서가 다르다. 이 글에서 실행한 Latent TransFuser는 **현재 전방 카메라 3개와 자차 상태**를 입력받는다. 자차 상태에는 속도·가속도와 좌회전·직진 같은 주행 명령이 들어간다. [원본 전처리](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_features.py)

<figure class="post-figure">

[![OpenScene Mini의 같은 시각에 촬영한 왼쪽 전방, 정면, 오른쪽 전방 원본 카메라 영상](/content/images/blog/navsim-driving-evaluation/front-cameras.webp)](/content/images/blog/navsim-driving-evaluation/front-cameras.webp)

<figcaption>OpenScene Mini의 같은 시각에 촬영한 전방 카메라 3개. Motional nuPlan / OpenScene.</figcaption>
</figure>

세 영상 전체를 그대로 가로로 줄이는 방식은 아니다. 원본 전처리는 좌우 영상과 정면 영상에서 정해진 영역을 잘라 이어 붙인다. 그 결과를 1024 × 256으로 줄여 영상 인코더에 넣는다. 따라서 원본 사진과 모델이 실제로 보는 영상을 함께 확인해야 한다.

<figure class="post-figure">

[![세 전방 카메라를 원본 전처리로 잘라 이어 붙인 1024×256 모델 입력](/content/images/blog/navsim-driving-evaluation/model-input.webp)](/content/images/blog/navsim-driving-evaluation/model-input.webp)

<figcaption>원본 전처리로 자르고 이어 붙인 실제 모델 입력. 1024 × 256.</figcaption>
</figure>

### 과거와 미래

기본 장면에는 현재를 포함한 과거 4프레임과 미래 8프레임이 있다. 과거 구간은 −1.5초부터 현재까지, 미래 구간은 0.5초부터 4초까지다. 실제로 과거 프레임을 몇 개 사용할지는 모델이 정한다. 위 Latent TransFuser는 현재 시각의 카메라를 사용한다. [장면 자료형](https://github.com/autonomousvision/navsim/blob/main/navsim/common/dataclasses.py)

<figure class="post-figure post-figure--diagram">

[![과거 네 프레임과 미래 여덟 pose를 0.5초 간격으로 표시한 타임라인](/content/images/blog/navsim-driving-evaluation/timeline.svg)](/content/images/blog/navsim-driving-evaluation/timeline.svg)

<figcaption>기본 장면은 과거 4프레임과 미래 8 pose로 구성한다. 미래 기록은 정답·평가에 사용한다. 개념도.</figcaption>
</figure>

미래 기록은 학습 정답과 평가 기준이다. 추론할 때 모델에 미래 위치를 알려주는 것이 아니다. 또한 장면마다 과거·미래 구간이 겹칠 수 있으므로, 가까운 프레임을 무작위로 나누기보다 **원본 주행 기록 단위의 학습·검증 분리**를 확인하는 편이 좋다.

## 미래 궤적

### BEV와 좌표

BEV(Bird’s-Eye View)는 위에서 내려다본 공간 표현이다. 같은 카메라 장면을 BEV로 보면 도로와 물체의 상대 위치를 확인하기 쉽다. 아래 배경은 데이터셋의 지도·물체 주석이며, 카메라 모델이 추정한 지도나 검출 결과는 아니다.

<figure class="post-figure">

[![앞선 카메라 장면의 데이터셋 지도와 물체를 자차 기준 평면에 표시한 BEV](/content/images/blog/navsim-driving-evaluation/scene-bev.webp)](/content/images/blog/navsim-driving-evaluation/scene-bev.webp)

<figcaption>같은 장면의 데이터셋 지도·물체 주석. 원점은 현재 자차 후륜 중심, 위쪽은 전방이다.</figcaption>
</figure>

이 예제의 궤적은 **현재 자차 후륜 중심**을 원점으로 사용한다. 전방이 +x, 왼쪽이 +y다. 모든 미래 위치는 같은 현재 좌표계에 놓인다. 각 미래 시각의 차량을 원점으로 다시 옮기는 방식이 아니다. [Trajectory 정의](https://github.com/autonomousvision/navsim/blob/main/navsim/common/dataclasses.py)

| 값 | 뜻 | 단위 |
| --- | --- | --- |
| `x` | 현재 원점에서 전방으로 이동한 거리 | m |
| `y` | 현재 원점에서 왼쪽으로 이동한 거리 | m |
| `heading` | 현재 기준 방향에 대한 미래 방향 | rad |

### 경로와 궤적

경로는 따라갈 공간상의 선을 나타낸다. 궤적은 **언제 어느 위치와 방향에 있을지**까지 담는다. 같은 선을 따라가더라도 1초 뒤의 목표 위치가 다르면 계획한 속도가 달라진다. [Nav2의 경로·제어 구조](/blog/nav2-navigation-study/)와 연결해서 볼 수 있다.

<figure class="post-figure">

[![공개 Latent TransFuser 가중치로 예측한 실제 4초 궤적과 일부 시각 라벨](/content/images/blog/navsim-driving-evaluation/timed-trajectory.webp)](/content/images/blog/navsim-driving-evaluation/timed-trajectory.webp)

<figcaption>공개 Latent TransFuser로 예측한 실제 4초 궤적. 점은 0.5초 간격이다.</figcaption>
</figure>

위 예제는 0.5초 간격으로 미래 `(x, y, heading)` 8개를 출력한다. 마지막 점은 4초 뒤의 pose다. 지도 위 선의 모양뿐 아니라 **점의 시각과 간격**도 함께 읽어야 한다.

## 위치 오차

기록된 운전자 위치를 `g`, 모델이 예측한 위치를 `p`라고 하자. 같은 시각의 두 위치 사이 거리를 구하면 위치 오차가 된다. 이 예제에서는 8개 시각을 비교한다.

```text
오차(t) = ||p(t) - g(t)||₂
ADE     = 8개 시각의 오차 평균
FDE     = 4초 시각의 오차
```

<figure class="post-figure post-figure--diagram">

[![기록 궤적과 예측 궤적의 같은 시각 점을 연결해 ADE 평균 거리와 FDE 끝점 거리를 설명한 그림](/content/images/blog/navsim-driving-evaluation/displacement.svg)](/content/images/blog/navsim-driving-evaluation/displacement.svg)

<figcaption>ADE는 전체 위치 오차의 평균, FDE는 마지막 위치의 오차다. 가상 궤적을 사용한 개념도.</figcaption>
</figure>

ADE는 전체 구간에서 얼마나 떨어졌는지 보여준다. FDE는 마지막에 얼마나 벗어났는지 보여준다. 단위는 m이고 작을수록 기록과 가깝다. 두 수치를 함께 보면 초반부터 어긋난 궤적과 끝부분에서 크게 벌어진 궤적을 구분하는 데 도움이 된다.

다만 기록된 운전자 궤적이 유일한 정답 행동인 것은 아니다. 같은 차선 안에서 조금 다른 위치로 지나가도 합리적일 수 있다. 반대로 평균 오차가 작아도 차량의 외형이 장애물과 겹칠 수 있다. 그래서 **기록과의 거리**와 **주행 행동의 적절성**을 함께 평가한다. [NAVSIM v1 논문](https://arxiv.org/abs/2406.15349)

## 주행 평가

### 관측을 다시 받는 방식

기록 기반 open-loop에서는 정해진 관측을 보고 궤적을 예측한다. 내 예측이 기록과 달라져도 다음 관측이 내 행동에 맞춰 바뀌지는 않는다. 평가 장면을 독립적으로 처리하기 쉽지만, 잘못된 위치에서 다시 계획하는 능력을 직접 보기 어렵다.

상호작용 closed-loop에서는 행동이 환경과 다음 관측을 바꾼다. 모델은 달라진 관측을 받아 다시 계획한다. 작은 오차가 누적되는 과정과 오차에서 회복하는 행동을 볼 수 있다. [Pseudo-Simulation 논문](https://arxiv.org/abs/2506.04218)

<figure class="post-figure post-figure--diagram">

[![기록 기반 오픈루프, 환경 피드백이 있는 클로즈드루프, 미리 생성한 후속 관측을 평가하는 NAVSIM v2를 비교한 개념도](/content/images/blog/navsim-driving-evaluation/evaluation-modes.svg)](/content/images/blog/navsim-driving-evaluation/evaluation-modes.svg)

<figcaption>행동이 다음 관측에 반영되는 방식을 비교한 개념도.</figcaption>
</figure>

### v1의 4초 평가

NAVSIM v1은 실제 관측에서 한 번 예측한 계획을 4초 동안 실행한다. 제어기가 그 궤적을 추종할 때의 움직임을 계산하고, 주변 물체는 기록된 움직임을 재생한다. 에이전트는 그 4초 안에 새 관측을 받아 계획을 수정하지 않는다. [v1 논문](https://arxiv.org/abs/2406.15349)

따라서 모델이 그린 좌표만 보는 것과 평가 절차가 다르다. 예측 궤적을 따라 움직인 차량이 주행 가능 영역을 벗어나는지, 물체와 충돌하는지, 충분히 진행하는지 확인한다. 이 결과를 여러 세부 점수로 묶는다.

## PDMS와 EPDMS

v1의 PDMS는 충돌·주행 가능 영역과 진행·충돌 여유·승차감을 결합한다. v2의 EPDMS는 방향·신호 준수, 차선 유지, 시점 간 승차감 등을 추가한다. 구조는 **곱셈 패널티 × 가중 평균**이다. [지표 정의](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md)

<figure class="post-figure post-figure--diagram">

[![EPDMS의 충돌·영역·방향·신호 곱셈 항목과 진행·TTC·차선·승차감 가중 평균 항목](/content/images/blog/navsim-driving-evaluation/score-composition.svg)](/content/images/blog/navsim-driving-evaluation/score-composition.svg)

<figcaption>v2 EPDMS 구성. 괄호는 가중치이며, 패널티 필터와 단계별 집계도 적용한다. 개념도.</figcaption>
</figure>

| 항목 | 확인하는 행동 | 값 또는 가중치 |
| --- | --- | --- |
| NC | 책임이 있는 충돌 여부 | 곱셈: 0, 0.5, 1 |
| DAC | 주행 가능 영역 준수 | 곱셈: 0, 1 |
| DDC | 주행 방향 준수 | 곱셈: 0, 0.5, 1 |
| TLC | 신호 준수 | 곱셈: 0, 1 |
| EP | 경로를 따라 진행한 정도 | 가중치 5 |
| TTC | 충돌까지의 시간 여유 | 가중치 5 |
| LK | 차선 유지 | 가중치 2 |
| HC | 과거 움직임과 이어지는 승차감 | 가중치 2 |
| EC | 연속 시점 계획 간 승차감 | 가중치 2 |

v2는 사람이 같은 장면에서 위반한 항목을 이용해 오탐 패널티도 거른다. 예를 들어 정적 장애물을 피하려고 잠시 반대편 차선을 사용하는 상황이 있다. 필터 적용 뒤 곱셈 항목이 0이면 해당 단계 점수도 0이 된다. **전체 점수와 감점 항목을 함께** 확인해야 하는 이유다. [필터와 수식](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md)

## v2의 Pseudo-simulation

### 위치가 달라졌을 때의 관측

기록된 차선 중앙에서 좋은 계획을 만들더라도, 차가 조금 옆으로 벗어난 상태에서 잘 회복한다는 보장은 없다. 그런 상태를 평가하려면 그 위치에서 보일 관측이 필요하다.

v2는 다른 위치·방향·속도에 대응하는 후속 관측을 **평가 전에 준비**한다. 영상은 주행 장면을 재구성하는 3D Gaussian Splatting 계열 방법으로 만든다. 모델이 기록된 위치 주변의 다른 상태에서도 어떻게 계획하는지 보기 위한 구성이다. [v2 논문](https://arxiv.org/html/2506.04218v3)

<figure class="post-figure post-figure--diagram">

[![실제 초기 장면에서 4초 주행한 끝점과 가까운 후속 관측에 높은 가중치를 주는 두 단계 평가](/content/images/blog/navsim-driving-evaluation/pseudo-stages.svg?v=2)](/content/images/blog/navsim-driving-evaluation/pseudo-stages.svg?v=2)

<figcaption>마름모는 1단계 끝점, 원은 후속 장면의 시작 위치다. A가 가까워 높은 가중치를 받는다. 위치는 설명을 위한 가상 배치다.</figcaption>
</figure>

### 두 단계의 연결

첫 단계는 실제 초기 관측에서 모델의 4초 계획을 평가한다. 두 번째 단계는 미리 준비한 후속 장면 각각에서 새 계획을 예측하고 4초 동안 평가한다. 첫 단계가 끝난 위치에 가까운 후속 장면의 점수에 더 큰 가중치를 준다.

후속 장면 점수를 가중 결합한 뒤 첫 단계 점수와 곱해 집계한다. 내가 도달한 위치 주변에서 어떻게 행동할지를 더 크게 반영하려는 방식이다. 모든 후속 장면을 같은 비중으로 평균내는 방식과 다르다. [두 단계 집계](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md#pseudo-closed-loop-aggregation)

### 완전한 Closed-loop와의 차이

후속 영상은 사전 생성돼 있다. 매 시각 내 행동에 맞춰 새 영상을 만들고 다시 관측하는 완전한 상호작용 시뮬레이터와는 절차가 다르다. 각 단계 안에서 자차 에이전트는 하나의 계획을 실행한다. [v2 논문](https://arxiv.org/html/2506.04218v3)

v2는 주변 차량이 자차에 반응하는 IDM 정책도 지원한다. 보행자·정적 물체 등은 기록을 재생한다. 주변 차량이 반응하더라도 자차 모델에 새 관측이 돌아오는 것은 아니다. 공식 두 단계 평가는 반응형 주변 차량을 기본으로 사용한다. [교통 정책](https://github.com/autonomousvision/navsim/blob/main/docs/traffic_agents.md)

## 예제 모델

NAVSIM은 여러 에이전트를 같은 인터페이스로 실행한다. 센서를 보지 않는 기준선도 함께 두면 영상 모델의 결과를 해석하기 쉽다.

| 모델 | 입력과 역할 |
| --- | --- |
| Constant Velocity | 현재 속도를 유지하는 간단한 기준선 |
| EgoStatusMLP | 속도·가속도·주행 명령만 사용하는 학습 기준선 |
| TransFuser | 카메라와 실제 LiDAR BEV 특징 결합 |
| Latent TransFuser | 카메라와 학습 가능한 latent 공간 표현 결합 |

TransFuser는 영상과 공간 특징을 여러 단계에서 결합한다. Latent TransFuser는 실제 LiDAR 입력 대신 학습 가능한 latent 표현을 쓰는 구성이다. **BEV는 공간 표현, LiDAR는 센서**이므로 BEV라는 말만으로 실제 LiDAR 사용 여부를 판단할 수 없다. [기준 모델](https://github.com/autonomousvision/navsim/blob/main/docs/agents.md) · [latent 분기](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_backbone.py)

<figure class="post-figure post-figure--diagram">

[![현재 전방 카메라와 자차 상태, 이미지 인코더, 학습 가능한 latent BEV, 트랜스포머와 예측 헤드의 연결](/content/images/blog/navsim-driving-evaluation/latent-transfuser.svg)](/content/images/blog/navsim-driving-evaluation/latent-transfuser.svg)

<figcaption>카메라 특징과 학습 가능한 latent 공간 표현을 결합한다. 이 구성에는 실제 LiDAR 입력이 없다. 개념도.</figcaption>
</figure>

이 예제의 학습은 기록된 미래 궤적을 따라가도록 하는 모방학습이다. 원본 모델은 궤적 손실 외에 물체와 BEV 의미 정보의 보조 손실도 사용한다. 내부 특징이 주변 공간을 표현하도록 함께 학습하는 것이다. 학습 손실 자체가 EPDMS인 것은 아니다. [원본 손실](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_loss.py)

## Mini 실행 예제

### 학습 전후 비교

Perception Studio에서는 원본 NAVSIM의 전처리·모델·손실·Adam을 연결해 작은 추가 학습을 실행했다. 한 기록에서 학습 57장면을, 다른 기록에서 검증 51장면을 골랐다. 공개 Latent TransFuser 가중치에서 시작해 배치 크기 4로 **옵티마이저를 8회 업데이트**했다.

<figure class="post-figure">

[![검증 51장면의 ADE와 FDE를 공개 가중치, 추가 학습, 등속 기준선 사이에서 비교한 실제 그래프](/content/images/blog/navsim-driving-evaluation/validation-errors.webp)](/content/images/blog/navsim-driving-evaluation/validation-errors.webp)

<figcaption>같은 검증 장면 51개의 실제 위치 오차. 추가 학습 후 오차가 증가했다. EPDMS 측정 결과와 구분한다.</figcaption>
</figure>

| 모델 | ADE | FDE |
| --- | ---: | ---: |
| 공개 가중치 | 0.762 m | 1.865 m |
| 8회 업데이트 후 | 1.327 m | 2.895 m |
| 등속 기준선 | 2.161 m | 5.007 m |

추가 학습 후 오차가 커졌다. 영상 인코더와 궤적 헤드 모두에 기울기가 전달됐고 실제 가중치도 바뀌었지만, 성능이 좋아진 것은 아니다. 이 실행은 한 에포크도 마치지 않은 제한 실험이며, 전체 원본 학습이나 최신 최고 성능을 재현한 결과로 제시하지 않는다.

### 실제 장면에서 확인

평균 오차를 확인한 뒤에는 차이가 큰 장면을 직접 연다. 아래는 같은 카메라 입력에서 공개 가중치와 추가 학습 후 예측을 비교한 사례다. 선의 모양뿐 아니라 마지막 점이 기록된 위치에 얼마나 가까운지도 함께 본다.

<figure class="post-figure">

[![같은 실제 카메라 입력에서 기록 궤적과 학습 전후 예측을 비교한 실패 사례](/content/images/blog/navsim-driving-evaluation/update-regression.webp)](/content/images/blog/navsim-driving-evaluation/update-regression.webp)

<figcaption>초록 실선·원은 기록, 파랑 점선·삼각형은 공개 가중치, 갈색 일점쇄선·사각형은 추가 학습 후 예측이다. 오차가 증가한 사례를 골랐다.</figcaption>
</figure>

이 장면의 ADE는 0.179 m에서 1.916 m로 증가했다. 그림은 악화된 사례를 살펴보려고 선택했으며 무작위 대표 장면은 아니다. 전체 성능은 위의 검증 51장면 결과로 판단한다.

### 프로그램에서 보기

검수 화면에서는 전체 오차와 사례를 함께 보고, **Camera input**으로 실제 모델 입력과 궤적 비교를 전환한다. 입력이 무엇인지 먼저 확인하고, 같은 장면의 예측과 기록을 비교하는 흐름이다.

<figure class="post-figure">

[![Perception Studio에서 전체 51개 장면의 학습 전후 ADE·FDE와 선택한 장면의 실제 카메라 입력을 표시한 화면](/content/images/blog/navsim-driving-evaluation/studio-review.webp)](/content/images/blog/navsim-driving-evaluation/studio-review.webp)

<figcaption>실제 Perception Studio 화면. 위는 전체 오차, 아래는 선택한 장면의 카메라 입력이다.</figcaption>
</figure>

체크포인트를 다시 불러와 검증 51장면을 추론했을 때 저장한 예측과 최대 차이는 0이었다. 이는 저장·재실행의 재현성을 확인한 결과다. 공개 가중치의 전체 사전학습 데이터와 이번 검증 기록의 중복 여부까지 별도로 입증한 것은 아니다.

## 결과를 비교할 때

같은 모델이라도 평가 조건이 달라지면 점수의 의미가 달라진다. 아래 범위를 함께 적어야 결과를 비교할 수 있다.

| 확인할 범위 | 구분하는 이유 |
| --- | --- |
| 데이터·장면 필터 | Mini와 전체 평가, 쉬운 장면과 어려운 장면의 차이 |
| 센서·과거 관측 | 현재 영상만 쓰는지, 시간 정보·LiDAR도 쓰는지 |
| 체크포인트·학습 조건 | 공개 가중치와 추가 학습 모델의 차이 |
| 평가 버전·교통 정책 | PDMS·EPDMS, 기록 재생·반응형 차량의 차이 |
| 점수 종류 | 기록과의 ADE·FDE인지, 행동 평가 점수인지 |

위 Mini 실행에서 측정한 것은 **기록된 미래 위치와의 ADE·FDE**다. NAVSIM 주행 점수를 비교할 때는 정해진 분할과 metric cache, 주변 교통 정책, 공식 PDMS·EPDMS 평가 절차를 맞춘다. 위치 예측이 잘 맞는지와 실제로 적절한 행동을 계획하는지를 구분해서 읽는 것이 핵심이다.

## 출처

- [NAVSIM v1 논문](https://arxiv.org/abs/2406.15349)
- [Pseudo-Simulation 논문](https://arxiv.org/html/2506.04218v3)
- [NAVSIM 코드와 문서](https://github.com/autonomousvision/navsim)
- [Perception Studio 실행 코드](https://github.com/YooJuno/perception_studio)

사진·지도는 Motional nuPlan / OpenScene의 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 자료를 변환했다. 개념도는 직접 작성했고, 이미지별 원본·변환과 모델 리비전·실험 조건은 [출처 기록](https://github.com/YooJuno/YooJuno.github.io/blob/main/src/content/blog/navsim-driving-evaluation/SOURCES.md)에 정리했다.
