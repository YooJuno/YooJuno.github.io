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

NAVSIM은 **실제 주행 데이터로 모델의 미래 궤적과 주행 행동을 평가하는 프레임워크**다. 카메라 등으로 주변을 보고, 앞으로 어떻게 움직일지 계획한 결과를 비교한다. [공식 저장소](https://github.com/autonomousvision/navsim)


<figure class="post-figure">

[![실제 주변 카메라 여덟 개와 가운데 위에서 내려다본 장면을 함께 보여주는 NAVSIM 공식 예제 애니메이션](/content/images/blog/navsim-driving-evaluation/surround.webp)](/content/images/blog/navsim-driving-evaluation/surround.webp)

<figcaption>NAVSIM 공식 예제. 주변 카메라와 같은 장면의 BEV를 함께 보여준다. NAVSIM contributors / Motional nuPlan.</figcaption>
</figure>

**관측 → 주행 모델 → 미래 궤적 → 짧은 시뮬레이션 → 점수**


<figure class="post-figure post-figure--diagram">

[![현재 관측, 주행 에이전트, 짧은 주행 시뮬레이션, 행동 평가를 연결한 흐름도](/content/images/blog/navsim-driving-evaluation/workflow.svg)](/content/images/blog/navsim-driving-evaluation/workflow.svg)

<figcaption>관측을 궤적으로 바꾸고, 짧은 주행을 계산해 평가한다. 개념도.</figcaption>
</figure>

## 입력

모델마다 사용하는 센서가 다르다. 여기서 실행한 Latent TransFuser는 **현재 전방 카메라 3개와 속도·가속도·주행 명령**을 입력받는다. [원본 전처리](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_features.py)


<figure class="post-figure">

[![OpenScene Mini의 같은 시각에 촬영한 왼쪽 전방, 정면, 오른쪽 전방 원본 카메라 영상](/content/images/blog/navsim-driving-evaluation/front-cameras.webp)](/content/images/blog/navsim-driving-evaluation/front-cameras.webp)

<figcaption>OpenScene Mini의 같은 시각에 촬영한 전방 카메라 3개. Motional nuPlan / OpenScene.</figcaption>
</figure>

세 영상에서 필요한 영역을 잘라 가로로 이어 붙인다.


<figure class="post-figure">

[![세 전방 카메라를 원본 전처리로 잘라 이어 붙인 1024×256 모델 입력](/content/images/blog/navsim-driving-evaluation/model-input.webp)](/content/images/blog/navsim-driving-evaluation/model-input.webp)

<figcaption>원본 전처리로 자르고 이어 붙인 실제 모델 입력. 1024 × 256.</figcaption>
</figure>

장면에는 과거와 미래 기록이 함께 있다. **미래 기록은 정답이며, 추론 입력에 넣지 않는다.** 실제로 사용하는 과거 프레임 수는 모델별로 다르다. [장면 구성](https://github.com/autonomousvision/navsim/blob/main/navsim/common/dataclasses.py)


<figure class="post-figure post-figure--diagram">

[![과거 네 프레임과 미래 여덟 pose를 0.5초 간격으로 표시한 타임라인](/content/images/blog/navsim-driving-evaluation/timeline.svg)](/content/images/blog/navsim-driving-evaluation/timeline.svg)

<figcaption>기본 장면은 과거 4프레임과 미래 8 pose로 구성한다. 미래 기록은 정답·평가에 사용한다. 개념도.</figcaption>
</figure>

## 미래 궤적

BEV는 위에서 내려다본 공간 표현이다. 아래 배경은 데이터셋의 지도·물체 주석이며, 모델이 추정한 결과는 아니다.


<figure class="post-figure">

[![앞선 카메라 장면의 데이터셋 지도와 물체를 자차 기준 평면에 표시한 BEV](/content/images/blog/navsim-driving-evaluation/scene-bev.webp)](/content/images/blog/navsim-driving-evaluation/scene-bev.webp)

<figcaption>같은 장면의 데이터셋 지도·물체 주석. 원점은 현재 자차 후륜 중심, 위쪽은 전방이다.</figcaption>
</figure>

모델은 미래 4초 동안의 위치와 방향을 예측한다. 이 예제는 0.5초 간격의 `(x, y, heading)` 8개다. **어디로 갈지와 언제 그곳에 있을지**가 함께 들어간다. [궤적 형식](https://github.com/autonomousvision/navsim/blob/main/navsim/common/dataclasses.py)


<figure class="post-figure">

[![공개 Latent TransFuser 가중치로 예측한 실제 4초 궤적과 일부 시각 라벨](/content/images/blog/navsim-driving-evaluation/timed-trajectory.webp)](/content/images/blog/navsim-driving-evaluation/timed-trajectory.webp)

<figcaption>공개 Latent TransFuser로 예측한 실제 4초 궤적. 점은 0.5초 간격이다.</figcaption>
</figure>

기록된 운전자 위치와 같은 시각끼리 비교하면 ADE·FDE를 계산할 수 있다. 단위는 m이며, 작을수록 기록과 가깝다.


<figure class="post-figure post-figure--diagram">

[![기록 궤적과 예측 궤적의 같은 시각 점을 연결해 ADE 평균 거리와 FDE 끝점 거리를 설명한 그림](/content/images/blog/navsim-driving-evaluation/displacement.svg)](/content/images/blog/navsim-driving-evaluation/displacement.svg)

<figcaption>ADE는 전체 위치 오차의 평균, FDE는 마지막 위치의 오차다. 가상 궤적을 사용한 개념도.</figcaption>
</figure>

## 주행 평가

기록과 다른 궤적도 합리적일 수 있고, 위치 오차가 작아도 충돌할 수 있다. NAVSIM은 궤적을 제어기로 추종시켜 **충돌·진행·규칙·승차감**을 함께 본다. [v1 논문](https://arxiv.org/abs/2406.15349)


<figure class="post-figure post-figure--diagram">

[![기록 기반 오픈루프, 환경 피드백이 있는 클로즈드루프, 미리 생성한 후속 관측을 평가하는 NAVSIM v2를 비교한 개념도](/content/images/blog/navsim-driving-evaluation/evaluation-modes.svg)](/content/images/blog/navsim-driving-evaluation/evaluation-modes.svg)

<figcaption>행동이 다음 관측에 반영되는 방식을 비교한 개념도.</figcaption>
</figure>

v1은 한 번 예측한 계획을 4초 동안 실행하며, 주변 물체는 기록을 재생한다. 그동안 모델은 새 관측을 받아 계획을 수정하지 않는다.


<figure class="post-figure post-figure--diagram">

[![EPDMS의 충돌·영역·방향·신호 곱셈 항목과 진행·TTC·차선·승차감 가중 평균 항목](/content/images/blog/navsim-driving-evaluation/score-composition.svg)](/content/images/blog/navsim-driving-evaluation/score-composition.svg)

<figcaption>v2 EPDMS 구성. 괄호는 가중치이며, 패널티 필터와 단계별 집계도 적용한다. 개념도.</figcaption>
</figure>

v1의 PDMS를 확장한 v2 EPDMS는 신호·방향·차선 유지 등을 더 평가한다. 점수는 곱셈 패널티와 가중 평균을 결합하므로 **전체 점수와 감점 항목을 함께** 확인한다. [지표 정의](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md)

## v2의 Pseudo-simulation

차가 기록된 위치에서 벗어났을 때의 행동도 보려고, 다른 위치·방향·속도의 후속 관측을 3D Gaussian Splatting으로 미리 준비한다. **첫 4초 주행의 끝점에 가까운 후속 장면을 더 크게 반영**한다. [v2 논문](https://arxiv.org/html/2506.04218v3)


<figure class="post-figure post-figure--diagram">

[![실제 초기 장면에서 4초 주행한 끝점과 가까운 후속 관측에 높은 가중치를 주는 두 단계 평가](/content/images/blog/navsim-driving-evaluation/pseudo-stages.svg)](/content/images/blog/navsim-driving-evaluation/pseudo-stages.svg)

<figcaption>1단계 끝점과 가까운 후속 장면에 높은 가중치를 준다. A·B·C는 가상 후보다.</figcaption>
</figure>

매 시각 새 영상을 만드는 완전한 상호작용 시뮬레이션은 아니다. 주변 차량은 IDM으로 반응할 수 있지만, 자차 모델은 각 단계 안에서 하나의 계획을 실행한다. [교통 정책](https://github.com/autonomousvision/navsim/blob/main/docs/traffic_agents.md)

## 예제 모델

NAVSIM에는 등속 이동, 자차 상태만 쓰는 MLP, 카메라·LiDAR를 결합하는 TransFuser 등의 기준 모델이 있다. 아래는 카메라와 학습 가능한 latent 표현을 사용하는 **Latent TransFuser**다. [기준 모델](https://github.com/autonomousvision/navsim/blob/main/docs/agents.md)


<figure class="post-figure post-figure--diagram">

[![현재 전방 카메라와 자차 상태, 이미지 인코더, 학습 가능한 latent BEV, 트랜스포머와 예측 헤드의 연결](/content/images/blog/navsim-driving-evaluation/latent-transfuser.svg)](/content/images/blog/navsim-driving-evaluation/latent-transfuser.svg)

<figcaption>카메라 특징과 학습 가능한 latent 공간 표현을 결합한다. 이 구성에는 실제 LiDAR 입력이 없다. 개념도.</figcaption>
</figure>

## 프로그램에서 보기

Perception Studio에서는 실제 카메라 입력과 예측·기록 궤적을 번갈아 확인한다. 전체 오차를 보고, 차이가 큰 장면으로 이동해 원인을 살펴보는 흐름이다.


<figure class="post-figure">

[![Perception Studio에서 전체 51개 장면의 학습 전후 ADE·FDE와 선택한 장면의 실제 카메라 입력을 표시한 화면](/content/images/blog/navsim-driving-evaluation/studio-review.webp)](/content/images/blog/navsim-driving-evaluation/studio-review.webp)

<figcaption>실제 Perception Studio 화면. 위는 전체 오차, 아래는 선택한 장면의 카메라 입력이다.</figcaption>
</figure>

화면은 Mini의 검증 51장면에서 측정한 **ADE·FDE**다. 공개 가중치를 8회 추가 학습한 예제이며, EPDMS나 전체 NAVSIM 벤치마크 결과로 해석하지 않는다. `mini` 데이터 묶음과 `navtrain`·`navtest` 같은 평가 분할도 구분해야 한다. [분할 정의](https://github.com/autonomousvision/navsim/blob/main/docs/splits.md)

사진·지도는 Motional nuPlan / OpenScene의 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 자료를 변환했고, 개념도는 직접 작성했다. [그림 출처·실험 조건](https://github.com/YooJuno/YooJuno.github.io/blob/main/src/content/blog/navsim-driving-evaluation/SOURCES.md)
