---
title: "CenterPoint 3D 객체 검출"
slug: "lidar-object-detection"
date: "2026-11-15"
createdAt: "2026-11-15T16:42:28+09:00"
updated: "2026-12-31"
category: "Perception"
tags:
  - LiDAR
  - 3D Detection
  - CenterPoint
  - Argoverse 2
summary: "Center Heatmap의 학습 타깃과 Box Decoding. Argoverse 2의 차량 한 대에서 CenterPoint tiny의 예측을 정답 박스와 비교했다."
---

**CenterPoint**는 BEV에서 객체 중심을 찾고 해당 위치의 특징으로 3D 박스를 복원한다. LiDAR Studio에서는 사전 학습된 ONNX 모델을 실행한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>LiDAR 기반 3D Object Detection · Center-based</dd>
<dt>입력</dt><dd>차량 기준으로 정렬한 LiDAR 포인트 클라우드 한 프레임</dd>
<dt>출력</dt><dd>중심 좌표, 길이·폭·높이, yaw, score, 클래스</dd>
</dl>

[검출 모델 비교](/blog/lidar-based-3d-object-detection/#모델별-구조) · [Argoverse 2 추론](#argoverse-2-추론) · [LiDAR Studio 소스](https://github.com/YooJuno/lidar_studio/tree/4107c96b558ec73ccb3b418c1d66f57c43472769)

## 1. 검출 결과의 의미

<div class="post-compact-table">

| 작업 | 결과 | 예시 |
| --- | --- | --- |
| [지면 분리](/blog/lidar-ground-segmentation/) | 점별 지면·비지면 판정 | 바닥과 바닥 위의 점 분리 |
| [클러스터링](/blog/lidar-point-cloud-clustering/) | 인접 점 집합·기하 박스 | 서로 떨어진 점 묶음 구분 |
| 객체 검출 | 클래스·점수·3D 박스 | Car로 예측한 위치·치수·방향 |
| 객체 추적 | 시간에 걸친 ID·상태 추정 | 이전 프레임의 차량과 현재 검출 연결 |

</div>

앱의 검출 어댑터는 다음 형식의 박스를 읽는다.

```text
[center_x, center_y, center_z,
 length, width, height,
 yaw, score, class]
```

좌표·치수는 m, yaw는 radian이다. 회전 박스의 `center_z`는 중심 높이이며 바닥 높이가 아니다. 학습 모델이 예측한 치수는 클러스터의 관측 점만 감싼 박스와 다를 수 있다.

[Box Decoding](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/src/algorithms/detection.cpp).

## 2. Pillar와 CenterPoint

<div id="21-점군에서-bev-특징으로" class="post-heading-anchor" aria-hidden="true"></div>

### 2.1 BEV Feature Encoding

점군은 프레임마다 점 수와 배치가 다르다. Pillar 방식은 XY 평면을 격자로 나누고, 각 수직 기둥 안의 점을 특징 벡터로 바꾼 뒤 평면에 배치한다. 이 **BEV(Bird's-Eye View) 특징 맵**에 2D 합성곱을 적용할 수 있다.

PointPillars 논문의 핵심은 이러한 **점군 인코딩**이다. 반면 CenterPoint는 BEV에서 **물체 중심을 찾고 박스 속성을 회귀하는 검출 방식**이다. 서로 다른 단계의 개념이며, 앱의 두 모델도 pillar 인코더와 CenterPoint 계열 head를 함께 사용한다. [PointPillars, CVPR 2019](https://arxiv.org/abs/1812.05784), [앱 모델 구성](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/python/lidar_detection/centerpoint.py).

![전체 정렬 점군에서 기하 분석과 학습 검출이 갈라지고 Pillar·BEV·CenterPoint head·후처리로 연결되는 구조도](./detection-pipeline.svg)

그림의 학습 경로는 앱의 실제 입력 분기를 요약한 것이다. 지면 분리·군집화는 검출 모델의 필수 전처리 단계가 아니다.

### 2.2 중심과 박스 속성

[Yin 외, CVPR 2021, §4](https://arxiv.org/pdf/2006.11275#page=3)에서는 위에서 내려다본 평면인 BEV(Bird’s-Eye View)에 클래스별 중심을 표시한다. 차량 중심에 포인트가 하나도 없어도 그 위치가 학습 타깃이다.

1. **좌표 정렬** — 포인트와 GT 박스를 같은 좌표계에 둔다. 학습 샘플을 회전할 때는 박스 중심과 yaw에도 같은 회전을 적용한다.
2. **Center Heatmap** — GT 중심을 출력 격자에 투영한다. 해당 클래스의 중심 셀에 값 1을 두고 주변에 Gaussian을 그린다. 중심에 가까운 셀의 오답에는 더 작은 가중치를 준다.
3. **Box Regression** — 중심 셀에서 셀 내부의 XY offset, 중심 높이 Z, 크기의 로그값, yaw의 sin과 cos을 학습한다. 방향을 두 값으로 표현하면 −179°와 179°가 서로 가깝다.
4. **Loss** — Heatmap에는 변형된 Focal Loss, GT 중심 셀에서 읽은 박스 속성에는 L1 Loss를 적용해 가중치를 갱신한다.

원 논문은 첫 단계의 박스를 다시 평가하는 2단계 모델도 제안했다. 아래 그림에서 두 번째 단계는 BEV 특징을 재사용한다.

<figure class="post-figure">

![CenterPoint의 1단계 중심 검출과 2단계 박스 보정 구조](./stages.png)

<figcaption>CenterPoint의 2단계 구성. 첫 단계에서 중심과 박스를 예측하고, 두 번째 단계에서 중심과 옆면의 특징을 다시 읽어 박스와 점수를 보정한다. <a href="https://arxiv.org/pdf/2006.11275#page=4">Yin 외, 2021, 그림 2</a></figcaption>
</figure>

## 3. 모델 입력과 좌표계

### 3.1 전체 정렬 점군

앱은 지면·Display ROI 필터보다 먼저 검출용 점군을 준비한다. 따라서 화면에서 **Obstacles only**를 선택해도 모델에는 지면을 포함한 전체 정렬 점군이 들어간다. ROI를 좁혔다고 모델이 그 부분만 추론하는 것도 아니다.

단, ‘전체’는 원시 파일의 모든 값을 무조건 사용한다는 뜻은 아니다. 무효 반환 제거와 모델의 xyz 범위 제한, pillar당 점 수·최대 pillar 수 제한이 적용된다. [입력 준비·비동기 호출](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/src/viewer_app.cpp), [추론 프로세스 연결](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/src/learned_detector.cpp).

| 확인 항목 | 이유 |
| --- | --- |
| 축과 단위 | 센서 축을 모델이 기대하는 전방·좌측·위쪽 축과 m 단위로 맞춤 |
| roll·pitch | 중력 정렬이 틀리면 수평 도로·물체 높이 분포가 달라짐 |
| 지면 높이 | 모델 학습 좌표와 맞지 않으면 z 범위·높이 특징이 달라짐 |
| yaw 변환 | 표시 정렬 yaw를 추론 전 되돌리고, 출력 박스에 다시 적용하는 앱 규칙 확인 |
| 시각·프레임 | 다른 프레임의 박스를 현재 점군 위에 그리지 않도록 연결 |

이 정렬은 자동 deskew와 같지 않다. 움직이는 동안 수집한 점들의 시간 차이와 운동 왜곡은 별도 문제다.

### 3.2 네 번째 특징: intensity와 time lag

원본 파일은 `XYZI`를 저장할 수 있지만, 현재 어댑터의 모델 입력은 **XYZ와 시간 지연(time lag)**을 따른다. 단일 스캔이므로 시간 특징은 0이다. 네 번째 값을 intensity로 채워 넣으면 의미가 바뀐다.

이후 pillar 안의 점 평균·셀 중심에 대한 상대 위치를 추가한다. tiny는 점당 9개, ShortRange는 10개 특징을 구성한다. 한 pillar는 최대 32개 점을 사용하며, 점을 제한할 때는 고정 seed의 순열을 사용한다.

다른 체크포인트를 쓸 때는 이 규칙을 그대로 복사하지 않는다. 입력 채널 의미·z 기준·voxel 크기·격자 크기·head stride·클래스 순서가 맞아야 한다. **ONNX 파일의 이름만 교체하는 방식으로 모델 호환성을 보장할 수 없다.** [특징 생성 `pillarize`](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/python/lidar_detection/centerpoint.py).

## 4. 앱의 두 모델

아래는 실행 시간이나 정확도 순위가 아니라 **고정한 소스의 입력 구성**이다.

<div class="post-compact-table">

| 항목 | CenterPoint tiny / Autoware v4.1 | AWML ShortRange / ConvNeXt 2.0 |
| --- | --- | --- |
| 모델 ID | `tiny` | `short_range` |
| XY 범위 | 각 축 `[-76.8, 76.8)` m | 각 축 `[-51.2, 51.2)` m |
| z 범위 | `[-4, 6)` m | `[-3, 5)` m |
| pillar XY 폭 | 0.32 m | 0.16 m |
| 입력 XY 격자 | 480 × 480 | 640 × 640 |
| 최대 pillar 수 | 40,000 | 64,000 |
| Head stride | 2 | 4 |
| 기본 score | 0.35 | 0.50 |

</div>

지원 클래스는 두 모델 모두 Car·Truck·Bus·Bicycle·Person이다. 모델의 클래스 인덱스와 앱 내부 enum·UI 비트마스크는 순서가 다를 수 있어 명시적인 매핑을 거친다.

원본 encoder와 head의 가중치를 유지하고, 앱 어댑터가 zero-fill·scatter를 연결한 실행 그래프를 만든다. 그 사이의 텐서 배치도 모델 계약의 일부다. [모델 범위·해시 정의](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/python/lidar_detection/models.py), [AWML 모델 카드](https://github.com/tier4/AWML/blob/9e44a974aae03a196003950898dc909cd0c680ad/projects/CenterPoint/docs/CenterPoint-ShortRange/v2/base.md).

ShortRange의 촘촘한 입력 격자가 모든 센서·거리에서 더 높은 정확도를 보장하지는 않는다. 학습 센서, 도로 환경, 물체 크기·밀도와 실행 장비가 달라지므로 같은 데이터에서 확인한다.

<div id="5-복호화와-중복-억제" class="post-heading-anchor" aria-hidden="true"></div>

## 5. Box Decoding과 NMS

현재 Python 어댑터의 `decode`는 다음 흐름이다.

```text
heatmap logits → sigmoid 점수 → 중심 후보
  → 격자 위치 + offset → 실제 XY
  → 높이·치수·회전 복원
  → 유효성 검사 → 중복 억제(NMS)
  → 클래스·점수·박스
```

| 출력 | 복원 방식 |
| --- | --- |
| 중심 XY | `(격자 인덱스 + offset) × voxel 폭 × head stride + 범위 시작점` |
| 크기 | log-space 치수에 지수 적용, 모델 축 순서를 앱의 length·width·height에 맞춤 |
| 회전 | 모델의 두 회전 성분에서 각도를 구하고 앱 yaw 규칙으로 변환 |
| 클래스·점수 | 현재 구현은 셀별 최대 클래스와 그 logit의 sigmoid 점수 사용 |

NMS(Non-Maximum Suppression)는 같은 물체 주변의 중복 후보를 줄이는 후처리다. 앱은 중심 거리와 **회전 BEV 박스의 IoU**를 이용하며 클래스별 예외도 포함한다. 이 IoU는 높이까지 포함하는 3D IoU와 다르다. 세부 상수·판정 순서는 고정한 `suppress` 구현을 기준으로 확인한다.

모델의 후보 생성, NMS, UI 점수 필터는 서로 다른 단계다. 결과가 없을 때 UI 임계값만 내려도 후보 생성이나 NMS에서 이미 제외된 박스를 복구할 수는 없다. [Decoding·NMS 코드](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/python/lidar_detection/centerpoint.py).

### Argoverse 2 추론

Argoverse 2의 [차량 포인트 193개가 관측된 프레임](/blog/lidar-based-3d-object-detection/#관측점과-차량-중심)을 [Autoware CenterPoint tiny v4.1](https://huggingface.co/AutowareFoundation/lidar_centerpoint/blob/494c8171def40bd36cc2feb323e0a5acbfab132b/README.md)로 추론했다. 이 모델은 Argoverse 2와 TIER IV 데이터로 사전 학습됐다. 추가 학습 없이 현재 스캔 전체를 입력했다.

- **입력** — 포인트 98,384개. X, Y, Z와 단일 스캔의 시간차 0을 사용했다.
- **Pillar** — XY를 0.32 m 간격으로 나눈 480 × 480 격자 중 6,818개에 포인트가 들어왔다.
- **Heatmap** — 출력은 240 × 240, 한 셀은 0.64 m다. Car 채널에서 아래 차량의 score는 0.80이었다.
- **후처리** — score 기준 0.35와 방향 유효성 검사, NMS를 거쳐 전체 클래스에서 박스 47개가 남았다.

![CenterPoint tiny가 출력한 Car Heatmap과 예측 박스. 파란 GT 박스에 비해 검은 점선의 오른쪽 끝이 짧다.](./heatmap.png)

붉은색은 모델이 출력한 Car score, ×는 offset을 적용한 예측 중심이다. 추론이 끝난 뒤 GT를 읽고 해당 차량의 정답 박스와 XY 중심이 가장 가까운 Car 박스를 골랐다.

### Box Decoding

두 중심은 같은 셀 `(176, 126)`에 있다. 어느 지점에 박스를 그릴지는 **셀 안의 offset**이 결정한다.

<div class="post-compact-table">

| 위치 | X | Y |
| --- | ---: | ---: |
| GT 중심의 격자 좌표 | 176.4231 | 126.4531 |
| GT offset | 0.4231 | 0.4531 |
| 예측 offset | 0.1738 | 0.4473 |

</div>

X 방향의 차이는 0.2493셀이다. 0.64 m를 곱하면 약 0.16 m다. 이 녹화에서 검출 좌표계의 원점은 차량 좌표계보다 전방으로 1.35018 m 떨어져 있다. 격자 시작점 −76.8 m와 이 차이를 반영해 차량 좌표로 변환했다.

```text
X = (176 + 0.1738) × 0.64 − 76.8
    + 1.35018
  = 37.30 m
Y = (126 + 0.4473) × 0.64 − 76.8
  = 4.13 m
```

<div class="post-compact-table">

| 차량 좌표계 (m) | GT | CenterPoint tiny |
| --- | ---: | ---: |
| 중심 X | 37.46 | 37.30 |
| 중심 Y | 4.13 | 4.13 |
| 중심 Z | 0.43 | 0.47 |
| 길이 | 4.67 | 4.30 |
| 폭 | 1.89 | 1.86 |
| 높이 | 1.74 | 1.72 |

</div>

이 차량의 **XY 중심 오차는 0.16 m**였다. 반면 차량 길이는 0.37 m 짧게 잡혔다. 그림 왼쪽의 두 박스는 거의 겹치지만 포인트가 드문 오른쪽에서 경계가 벌어진다. 한 대의 중심 오차로는 박스 전체의 정확도나 다른 차량의 검출률을 판단할 수 없다.

### 재현

[Argoverse 2 Sensor](https://www.argoverse.org/av2.html) validation의 `04994d08-156c-3018-9717-ba0e29be8153` 로그, `315971486059794000` ns 스캔을 사용했다. Heatmap과 박스 비교 그림은 [Wilson 외](https://arxiv.org/abs/2301.00493)의 데이터를 가공해 그렸다. [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

[재현 코드](/content/downloads/blog/lidar-based-3d-object-detection/av2_center.py)에 원본 로그 디렉터리와 [tiny 가중치](https://huggingface.co/AutowareFoundation/lidar_centerpoint/tree/494c8171def40bd36cc2feb323e0a5acbfab132b/tiny) 디렉터리를 전달한다. [LiDAR Studio의 Python 모듈](https://github.com/YooJuno/lidar_studio/tree/bdd4498cbdd1335f971c86410caa4372ecbb028d/python)과 ONNX Runtime CPU를 사용한다.

```bash
export PYTHONPATH=/path/to/lidar_studio/python
python av2_center.py "$LOG_DIR" "$MODEL_DIR"
```

## 6. 실제 화면과 점수 필터

![밝은 LiDAR Studio에서 CenterPoint tiny를 CPU로 실행하고 최소 표시 점수 0.35를 적용한 실제 검출 화면](./studio-detection-035.png)

**최소 표시 점수 0.35.** 공개 Patchwork++ 예제 `000000.bin`을 tiny 모델로 추론한 화면이다. 지면은 FugSeg로 분리해 표시에서 숨겼고, 클러스터 박스·추적 ID는 껐다. 화면의 박스는 학습 모델의 예측이다.

![동일한 프레임과 캐시된 예측에서 최소 표시 점수를 0.60으로 올린 LiDAR Studio 화면](./studio-detection-060.png)

**최소 표시 점수 0.60.** 모델·입력·시점은 그대로 두고 캐시된 예측의 표시 조건만 바꿨다. 남은 박스가 전부 정답이거나, 사라진 박스가 모두 오검출이라는 뜻은 아니다.

### 6.1 화면에서 확인할 항목

1. Align에서 바닥이 수평이고 높이 기준이 맞는지 확인한다.
2. Objects → Enable objects → CenterPoint tiny 또는 AWML ShortRange를 선택한다.
3. Detection ready와 실제 CPU·CUDA backend를 확인한다.
4. Targets와 Min score를 조절하고 박스의 중심·방향·크기를 점군과 비교한다.
5. 여러 프레임에서 가림·원거리·작은 물체의 검출 누락과 오검출을 확인한다.

**점수 0.60은 정답 확률 60%가 아니다.** 모델·클래스·환경에 따라 점수 분포가 다르며 확률 보정은 별도 검증이다. 현재 앱은 후보를 낮은 문턱으로 한 번 추론·캐시하고, Targets·Min score 변경은 재추론 없이 필터링한다.

화면은 ROS 없는 CPU 빌드의 실제 추론 결과다. 공개 예제의 정답 박스를 대조한 정확도 실험이나 GPU·실시간 성능 측정은 아니다. [앱 사용 안내](/utilities/lidar-studio/), [화면·모델 출처와 데이터 이용 조건](/content/images/blog/lidar-study/SOURCE.md).

<div id="7-검출과-추적" class="post-heading-anchor" aria-hidden="true"></div>

## 7. Detection과 Tracking

![KITTI 주행 장면에서 승용차와 자전거의 3D 검출 박스, 추적 ID와 최근 궤적이 이어지는 GIF](/content/images/utilities/lidar-studio/object-detection.gif)

**KITTI Raw 82–153번 연속 스캔.** 노란 `Bicycle #4`를 보면 7.2초 동안 같은 ID와 최근 궤적이 이어진다. 청록색 박스는 승용차다. AWML ShortRange의 최소 점수는 0.60으로 두고 FugSeg로 분리한 지면은 화면에서 숨겼다. [촬영 설정과 데이터 출처](https://github.com/YooJuno/lidar_studio/blob/c8cd339b164f28636bb4be98e250e7d1de5bf252/docs/media/SOURCE.md).

검출은 한 프레임에서 물체를 찾고, 추적은 여러 프레임의 검출을 연결한다. 같은 `#번호`는 이어지는 추적 ID를 뜻한다. 추적기는 Kalman 필터로 상태를 예측·보정하고 Hungarian 할당으로 관측을 연결한다. `weak`는 낮은 점수의 관측으로 기존 ID를 이은 박스이며, `est.`는 해당 프레임에서 예측으로 유지한 박스다. [앱 추적기](https://github.com/YooJuno/lidar_studio/blob/23f4a09599c2ce8200fffbe89ba9825bb587c08b/src/object_tracker.cpp).

궤적과 속도는 센서 기준 상대 운동이다. 자차가 전진하면 정지한 차량의 박스도 화면에서 움직일 수 있다. 세계 좌표 속도에는 시간에 맞춘 자차 자세와 좌표 변환이 필요하다. 추정기의 공분산·관측 보정 개념은 별도 글에서 다룬다. [EKF 센서 융합](/blog/ekf-sensor-fusion/).

## 8. 적용·평가 기준

### 8.1 오류 진단

| 현상 | 우선 점검 |
| --- | --- |
| 박스가 거의 없음 | 모델 로드·실제 backend → Targets → xyz 범위·높이 정렬 → 점수 |
| 박스가 기울거나 위치가 어긋남 | 센서 축·단위·yaw 변환·z 중심/바닥 기준 |
| 센서를 바꾸자 오검출 증가 | 학습 데이터와의 차이·점 밀도·시야·반사 특성 |
| ROI를 줄여도 추론 부하가 비슷함 | Display ROI와 전체 모델 입력의 분리 |
| 점군과 박스 시점이 다름 | 측정 시각·추론 지연·프레임 revision 연결 |
| 정지 물체의 추적 속도가 큼 | 자차 운동 미보상·불규칙한 프레임 간격·연결 오류 |

<div id="82-정답-데이터와-지표" class="post-heading-anchor" aria-hidden="true"></div>

### 8.2 Ground Truth와 평가 지표

검출 품질에는 **정답 클래스·3D 박스**가 필요하다. ROI 이름·클래스 힌트·모델 예측을 검토 없이 정답으로 사용하지 않는다. LiDAR Studio에서 추출한 미라벨 점군과 검출 학습용 주석도 구분한다.

```text
IoU_3D = 교집합 부피 / 합집합 부피
Precision = TP / (TP + FP)
Recall    = TP / (TP + FN)
```

TP 판정에는 클래스·거리 또는 IoU 기준과 일대일 매칭 규칙이 필요하다. AP는 여러 점수 문턱의 precision–recall 관계를 요약하며, 박스 개수나 단일 점수 설정의 정확도와 같지 않다. KITTI처럼 클래스별 IoU 기준을 쓰는 평가와 중심 거리 기반 평가는 동일 숫자로 직접 비교하지 않는다. [KITTI 3D 평가 기준](https://www.cvlibs.net/datasets/kitti/eval_object.php?obj_benchmark=3d).

| 비교 축 | 기록 |
| --- | --- |
| 검출 | 클래스별 precision·recall·AP와 박스 위치·크기·방향 오차 |
| 장면 | 거리·가림·소형 물체·낯선 구조·센서별 누락과 오검출 |
| 추적 | ID 전환·단절·재연결·예측 유지 오류 |
| 처리 | 전처리·추론·후처리·통신 지연과 결과가 사용되는 시점의 데이터 나이 |

학습·튜닝·최종 평가 데이터는 시퀀스·장소 단위로 분리해 인접 프레임이 섞이는 누수를 줄인다. 모델 준비 직후의 초기화 시간과 충분히 실행한 뒤의 처리 시간도 나눠 측정한다. 이 절은 적용 시 검증 기준이며, 본문 화면만으로 산출한 성능 수치는 없다.

## 9. 참고 자료

- [Lang 외, PointPillars, CVPR 2019](https://arxiv.org/abs/1812.05784): pillar 인코딩과 BEV 특징.
- [Yin 외, CenterPoint, CVPR 2021](https://arxiv.org/abs/2006.11275): 중심 기반 검출과 원논문의 추적 구성.
- [LiDAR Studio 모델 정의](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/python/lidar_detection/models.py), [전처리·ONNX·Box Decoding](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/python/lidar_detection/centerpoint.py).
- [Autoware tiny 모델 카드](https://huggingface.co/AutowareFoundation/lidar_centerpoint/blob/494c8171def40bd36cc2feb323e0a5acbfab132b/README.md), [AWML ShortRange 모델 카드](https://github.com/tier4/AWML/blob/9e44a974aae03a196003950898dc909cd0c680ad/projects/CenterPoint/docs/CenterPoint-ShortRange/v2/base.md): 논문과 구분해야 할 실제 배포 모델의 조건.
- [LiDAR Studio 검출 연결](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/src/learned_detector.cpp), [박스 변환](https://github.com/YooJuno/lidar_studio/blob/4107c96b558ec73ccb3b418c1d66f57c43472769/src/algorithms/detection.cpp), [시연에 사용한 추적기](https://github.com/YooJuno/lidar_studio/blob/23f4a09599c2ce8200fffbe89ba9825bb587c08b/src/object_tracker.cpp).
- [화면·모델 출처와 데이터 이용 조건](/content/images/blog/lidar-study/SOURCE.md).

**이전 글:** [Point Cloud Clustering](/blog/lidar-point-cloud-clustering/)
