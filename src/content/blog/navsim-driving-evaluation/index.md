---
title: "NAVSIM (Non-Reactive Autonomous Vehicle Simulation)"
slug: "navsim-driving-evaluation"
date: "2026-12-13"
createdAt: "2026-12-13T22:31:29+09:00"
category: "Planning"
tags:
  - NAVSIM
  - End-to-End Driving
  - TransFuser
  - Simulation
summary: "주행 계획 모델이 세 장의 카메라 사진으로 4초 뒤까지의 궤적을 만드는 과정과 NAVSIM의 평가 방식을 살펴본다."
updated: "2026-12-20"
---

자율주행차가 교차로에 다가간다. 차선과 앞차의 위치를 파악하고 나면, 이제 어느 차로를 따라가고 어디서부터 속도를 줄일지 정해야 한다. 이렇게 차가 앞으로 어떻게 움직일지 정하는 과정을 **주행 계획**(planning)이라고 한다.

[NAVSIM](https://github.com/autonomousvision/navsim)은 실제 도로에서 수집한 주행 기록으로 주행 계획 모델을 평가하는 도구다. 녹화를 한 지점에서 멈춘 뒤 모델에 그때까지의 관측을 주고, 앞으로 4초 동안 어떻게 운전할지 계획을 받는다. 그러면 같은 상황을 여러 모델에 보여 주고 각자 내놓은 계획을 비교할 수 있다.

Perception Studio에서는 카메라로 주행을 계획하는 Latent TransFuser를 실행했다. 공개 모델을 조금 더 학습시키면 운전자가 실제로 간 길에 더 가까워질까? 이 차이를 알아보려면 먼저 모델이 본 사진과 그 사진에서 만든 주행 계획을 함께 봐야 한다.

## 전방 카메라 세 대

<figure class="post-figure">

[![OpenScene Mini의 같은 순간을 촬영한 왼쪽 전방, 정면, 오른쪽 전방 카메라](/content/images/blog/navsim-driving-evaluation/front-cameras.webp)](/content/images/blog/navsim-driving-evaluation/front-cameras.webp)

<figcaption>OpenScene Mini 장면 5ccd6d1ffdc752a8. 왼쪽부터 CAM_L0, CAM_F0, CAM_R0. 정면 사진의 양 끝은 옆 카메라의 시야와 일부 겹친다. Motional nuPlan / OpenScene.</figcaption>
</figure>

같은 순간을 세 방향에서 찍은 사진이다. 정면 사진에만 집중하면 왼쪽에서 합류하는 길이나 오른쪽 도로 가장자리를 놓치기 쉽다. 실험에 쓴 **Latent TransFuser**는 세 사진에서 필요한 부분을 잘라 가로로 이어 붙인다.

<figure class="post-figure">

[![세 카메라에서 잘라낸 영역을 이어 붙여 가로 1024, 세로 256으로 줄인 모델 입력](/content/images/blog/navsim-driving-evaluation/model-input.webp)](/content/images/blog/navsim-driving-evaluation/model-input.webp)

<figcaption>세 사진에서 필요한 부분을 잘라 이어 붙인 뒤 1,024 × 256으로 축소했다. 앞 사진의 왼쪽 나무와 오른쪽 도로가 어디에 남았는지 비교할 수 있다.</figcaption>
</figure>

[전처리를 마친 영상](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_features.py)의 크기는 1,024 × 256이다. 영상과 함께 현재 속도, 가속도, 좌회전이나 직진 같은 주행 명령도 입력한다. 같은 교차로 사진이라도 정지해 있는 차와 이미 달리고 있는 차가 4초 뒤에 도달할 수 있는 위치는 다르기 때문이다.

사진은 실제 주행 기록인 nuPlan을 0.5초 간격으로 정리한 [OpenScene](https://github.com/OpenDriveLab/OpenScene)의 Mini 묶음에서 가져왔다. NAVSIM의 기본 장면에는 현재를 포함한 과거 네 프레임과 이후 여덟 프레임이 들어 있다. 이 모델은 현재 시점의 사진만 읽는다. 이후 여덟 프레임에 기록된 차의 위치는 나중에 예측과 비교할 때 쓴다.

## 모델이 내놓은 4초 계획

위 사진을 본 모델은 0.5초 뒤부터 4초 뒤까지 차량의 위치와 방향을 여덟 번 예측한다. 그 위치를 위에서 내려다본 지도에 하나씩 찍어 봤다.

<figure class="post-figure">

[![현재 후륜 중심에서 출발해 0.5초 간격으로 표시한 공개 모델의 예측 궤적](/content/images/blog/navsim-driving-evaluation/timed-trajectory.webp)](/content/images/blog/navsim-driving-evaluation/timed-trajectory.webp)

<figcaption>바로 위 입력 장면을 위에서 본 모습이다. 원점은 현재 뒷바퀴 축의 중심이다. x는 전방 거리, y는 왼쪽 거리다. 파란 점은 공개 가중치로 계산했다.</figcaption>
</figure>

맨 아래 검은 점이 지금의 차 위치다. 거기서 첫 파란 점까지는 약 3.5 m, 마지막 점까지는 전방으로 약 26 m다. 0.5초마다 점 하나를 찍었으니, **두 점 사이가 멀수록 그 구간을 빨리 지나겠다는 뜻**이다. 어디로 갈지 그린 경로에 이처럼 시간 정보까지 넣은 것이 궤적이다.

각 점에는 `(x, y, heading)`이 들어 있다. x는 전방 거리, y는 왼쪽 거리, heading은 현재 방향에 대한 회전각이다. 여덟 점의 기준은 모두 지금의 후륜 축 중심이다. 지도는 위치를 읽기 쉽게 나중에 겹쳤다. 이 실험의 [Latent TransFuser](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_backbone.py)는 실제 LiDAR 입력 없이 학습 가능한 공간 특징을 카메라 특징과 결합한다.

## 운전자가 실제로 간 위치와 비교하기

이제 멈춰 둔 녹화를 4초 더 재생하면 운전자가 실제로 지나간 여덟 위치를 알 수 있다. 예측한 0.5초 위치를 녹화의 0.5초 위치와 비교하고, 다음에는 1초 위치끼리 비교한다. 이 거리를 여덟 번 평균한 값이 **ADE**다. 마지막 4초 지점의 거리만 따로 본 값은 **FDE**다.

가령 처음 일곱 점이 일치하고 마지막 점만 4 m 앞서면 ADE는 0.5 m, FDE는 4 m다. 두 지표에는 x와 y를 모두 쓰고 회전각은 넣지 않는다.

```python
import numpy as np

def displacement_errors(predicted, recorded):
    # 각 행은 같은 시각의 (x, y, heading)
    delta = np.asarray(predicted)[:, :2] - np.asarray(recorded)[:, :2]
    error = np.linalg.norm(delta, axis=1)
    return error.mean(), error[-1]  # ADE, FDE (m)
```

## 추가 학습을 하면 기록에 더 가까워질까

공개 가중치로 출발해 학습 장면 57개를 준비했다. 원본 Adam 설정에서 배치 크기 4, 학습률 0.0001로 여덟 번 업데이트한 뒤 검증용 51장면에 같은 모델을 다시 돌렸다. 시간상 이웃한 장면은 사진과 미래 위치를 공유할 수 있어 학습과 검증에는 서로 다른 주행 기록을 썼다.

| 검증 51장면 평균 | ADE | FDE |
| --- | ---: | ---: |
| 등속 주행 | 2.161 m | 5.007 m |
| 공개 가중치 | 0.762 m | 1.865 m |
| 추가 학습 후 | 1.327 m | 2.895 m |

공개 모델에 비해 평균 오차는 **0.565 m**, 마지막 위치 오차는 **1.030 m** 커졌다. 추가 학습한 모델도 현재 속도를 그대로 유지하는 등속 주행보다는 기록에 가까웠다.

### 오차가 커진 교차로 장면

숫자만으로는 차로를 잘못 골랐는지, 같은 차로에서 속도를 다르게 잡았는지 알기 어렵다. 검증 장면 중 ADE가 0.179 m에서 1.916 m로 증가한 곳을 열어 세 궤적을 겹쳐 봤다.

<figure class="post-figure">

[![교차로에 접근하는 차량의 카메라 입력과 세 궤적. 추가 학습한 모델의 4초 뒤 예측이 실제 기록보다 약 4 m 앞선다.](/content/images/blog/navsim-driving-evaluation/update-regression.webp)](/content/images/blog/navsim-driving-evaluation/update-regression.webp)

<figcaption>OpenScene Mini 장면 a09c303a14ef5745. 초록 원은 실제 주행, 파란 삼각형은 공개 모델, 갈색 사각형은 추가 학습한 모델이다. 아래에서 위로 갈수록 차가 앞으로 나아간다.</figcaption>
</figure>

파란 삼각형과 초록 원은 거의 겹친다. 갈색 사각형도 같은 차선을 따라가지만 위로 갈수록 앞서 나간다. 마지막 점을 보면 실제 주행과 공개 모델은 전방 약 31 m, 추가 학습한 모델은 약 35 m다. 여기서 눈에 띄는 차이는 **같은 4초 동안 얼마나 멀리 가느냐**다.

<figure class="post-figure">

[![Perception Studio에서 모델별 평균 오차와 선택한 검증 장면의 카메라 입력을 확인하는 화면](/content/images/blog/navsim-driving-evaluation/studio-review.webp)](/content/images/blog/navsim-driving-evaluation/studio-review.webp)

<figcaption>바로 위 교차로와 같은 장면이다. Camera input을 켜면 모델이 본 영상을, 끄면 같은 장면의 예측 궤적을 볼 수 있다.</figcaption>
</figure>

[원본 손실 함수](https://github.com/autonomousvision/navsim/blob/0a380a9063d7162ec93d0f51e9990ebac585f720/navsim/agents/transfuser/transfuser_loss.py)로 궤적과 주변 물체, 도로 영역 분류를 함께 학습했다. 영상 인코더와 궤적 예측부 양쪽에서 가중치가 바뀌었다. 저장한 모델을 다시 불러와 검증한 결과도 저장 직전과 일치했다.

여덟 번의 업데이트로는 학습 데이터를 아직 한 바퀴 돌지 못했다. 이 결과로 추가 학습을 더 오래 했을 때의 변화를 예단하기는 어렵다. 공개 모델의 사전학습에 검증용 기록이 들어갔는지도 확인하지 못했다.

## 기록과 다른 궤적을 채점하는 법

교차로 앞에서 앞차가 감속했다고 하자. 기록보다 1 m 먼저 멈춘 계획과 1 m 늦게 멈춘 계획은 위치 오차가 같다. 하지만 뒤쪽에 여유 공간이 있고 앞차와의 간격이 1 m보다 좁다면 두 계획이 만들어 내는 상황은 다르다.

<figure class="post-figure">

[![NAVSIM 공식 예제의 주변 카메라 여덟 대와 중앙에 배치된 도로 및 차량 지도](/content/images/blog/navsim-driving-evaluation/surround.webp)](/content/images/blog/navsim-driving-evaluation/surround.webp)

<figcaption>중앙 그림에서 차량의 외곽과 주변 물체의 상대 위치를 볼 수 있다. NAVSIM 공식 예제 영상으로 앞의 Mini 학습 장면과는 다르다. NAVSIM contributors / Motional nuPlan.</figcaption>
</figure>

[NAVSIM v1](https://arxiv.org/abs/2406.15349)은 한 번 받은 계획을 제어기가 4초 동안 따라가는 과정을 계산한다. 다른 차량과 보행자는 기록된 대로 움직인다. 이때 내 차의 외곽이 주행 가능 영역을 벗어났는지, 충돌했는지, 얼마나 진행했는지 등을 평가한 값이 PDMS다.

v2의 [EPDMS](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md)는 신호와 진행 방향, 차선 유지, 연속된 계획 사이의 승차감까지 본다. 항목에 따라 점수에 영향을 주는 방식이 다르다.

| 계산 방식 | 항목 |
| --- | --- |
| 점수에 곱함 | 귀책 충돌(NC), 주행 가능 영역(DAC), 진행 방향(DDC), 신호(TLC) |
| 가중치 5 | 경로상 진행 정도(EP), 충돌 여유 시간 기준 충족(TTC) |
| 가중치 2 | 차선 유지(LK), 직전 움직임과의 연속성(HC), 연속 계획 사이의 승차감(EC) |

예를 들어 다른 조건을 모두 충족하고 차선 유지 점수만 0이면 가중 평균은 `14/16 = 0.875`다. 반면 주행 가능 영역 점수인 DAC가 0이면 다른 항목이 모두 좋아도 그 단계 점수는 0이다. 위 계산은 사람이 같은 장면에서 위반한 항목을 보정하는 필터까지 적용한 뒤의 값으로 가정했다.

## 첫 계획이 끝난 위치에서 다시 출발하면

앞서 본 교차로에서 갈색 궤적을 따라가면 4초 뒤에는 녹화된 카메라보다 약 4 m 앞에 있게 된다. 그 위치에서 다음 계획을 세울 때는 원래 사진과 다른 장면이 보여야 한다.

[v2의 Pseudo-Simulation](https://arxiv.org/html/2506.04218v3)은 여러 위치와 방향, 속도에 대응하는 후속 장면을 미리 준비한다. 다른 위치에서의 카메라 영상은 [3D Gaussian Splatting](/blog/gaussian-splatting/) 계열의 장면 재구성으로 만든다. 두 번째 단계에서 각 장면에 대해 다시 4초 계획을 평가한 뒤, 첫 단계 끝점에 가까운 장면의 점수에 더 큰 가중치를 준다.

가령 첫 단계 점수가 0.8이고 두 후속 장면의 점수가 각각 0.9와 0.3이라고 하자. 가중치가 3 대 1이면 후속 점수는 0.75, [두 단계를 합친 점수](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md#pseudo-closed-loop-aggregation)는 `0.8 × 0.75 = 0.60`이다. 실제 가중치는 끝점과의 거리로 정한다. 공식 두 단계 평가에서는 [주변 차량이 내 차에 반응하도록](https://github.com/autonomousvision/navsim/blob/main/docs/traffic_agents.md) 설정한다.

이번 Mini 실험에서 직접 구한 값은 ADE와 FDE다. 교차로에서 본 갈색 선이 운전자보다 더 앞서 간다는 사실은 알 수 있다. 그 계획이 실제로 신호나 앞차와의 간격에 어떤 영향을 미쳤는지 알려면 해당 장면의 지도와 주변 차량 기록을 넣고 별도로 주행 평가를 해야 한다.

## 실험 자료

[Perception Studio 학습 코드](https://github.com/YooJuno/perception_studio/blob/main/tools/navsim_training.py) · [장면 선택 코드](https://github.com/YooJuno/perception_studio/blob/main/tools/navsim_training_review.py) · [NAVSIM 분할 정의](https://github.com/autonomousvision/navsim/blob/main/docs/splits.md)

사진과 지도는 Motional nuPlan / OpenScene의 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 자료를 변환했다. 장면 ID, 모델 리비전, 그림별 원본과 처리 과정은 [출처 기록](https://github.com/YooJuno/YooJuno.github.io/blob/main/src/content/blog/navsim-driving-evaluation/SOURCES.md)에 정리했다.
