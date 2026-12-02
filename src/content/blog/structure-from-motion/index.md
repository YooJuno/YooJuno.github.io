---
title: "SfM (Structure from Motion)"
slug: "structure-from-motion"
date: "2026-12-02"
createdAt: "2026-12-02T10:05:17+09:00"
updated: "2026-12-02"
category: "Reconstruction"
tags:
  - SfM
  - COLMAP
  - Camera Pose
  - Bundle Adjustment
summary: "겹치는 사진에서 특징점을 연결하고, 카메라의 위치·방향과 희소 3D 점을 추정하는 과정. 삼각측량, 재투영 오차, COLMAP 실행 예시."
---

**Structure from Motion**(SfM)은 여러 위치에서 찍은 사진으로 **카메라 자세**와 **장면의 희소 3D 점**을 함께 추정한다. 예를 들어 건물 모서리가 세 사진에 나타나면 그 모서리를 공통 기준으로 삼아 촬영 위치와 3D 위치를 맞춘다. COLMAP의 증분 SfM은 먼저 두 이미지를 복원하고, 같은 점이 보이는 나머지 이미지를 차례로 추가한다. [Schönberger·Frahm, CVPR 2016][sfm-paper]

사진 폴더에서 직접 복원하려면 [COLMAP 실습](#colmap-실습)으로 바로 이동할 수 있다.

## 입력과 결과

| 항목 | 내용 |
| --- | --- |
| **입력 이미지** | 서로 겹치는 사진 또는 동영상 프레임. 한 카메라를 여러 위치로 옮겨서 촬영 가능 |
| **카메라 내부 파라미터** | 초점거리, 주점, 렌즈 왜곡. 보정값을 주거나 선택한 카메라 모델에서 일부를 추정 |
| **프레임별 카메라 자세** | 등록된 이미지의 위치와 방향. 같은 장면 좌표계에서 표현 |
| **희소 점군과 트랙** | 삼각측량으로 구한 3D 특징점과 각 점을 관측한 이미지·픽셀 목록 |

영상만으로도 시작할 수 있다. 촬영할 때는 같은 무늬나 모서리가 여러 프레임에 들어오도록 화면을 겹치고, 카메라 위치를 옆이나 사선으로 옮겨 시차를 확보한다. 건물을 찍는다면 정면과 두 사선에서 같은 창틀이 보이게 찍는 식이다. [COLMAP 촬영과 희소 복원 안내][colmap-sfm]

## 특징점 대응

- **검출과 기술자**. 이미지에서 코너나 질감이 뚜렷한 위치를 찾고, 주변 밝기 패턴을 수치 벡터로 표현한다. COLMAP의 대표적인 선택은 SIFT다. 픽셀 위치가 달라져도 벡터가 비슷한 점을 다른 이미지에서 찾을 수 있다.
- **이미지 쌍 매칭**. 두 이미지의 기술자를 비교해 같은 3D 점으로 보이는 후보를 고른다. 이미지 수가 적으면 모든 쌍을 비교하는 `exhaustive_matcher`를 쓸 수 있다. 영상에서는 `sequential_matcher`가 파일명 순서에 따라 인접 프레임을 비교한다.
- **기하 검증**. 대응 후보가 두 카메라 사이의 에피폴라 기하를 따르는지 확인한다. 한 이미지의 점을 지정하면 다른 이미지에서 그 점이 놓일 수 있는 위치는 에피폴라 선 위로 제한된다. RANSAC으로 모델을 추정하고 관계에서 크게 벗어난 후보를 걸러낸다. [논문 §4][sfm-paper] · [COLMAP 매칭 방식][colmap-match]

### 공개 드론 사진의 특징점 매칭

OpenDroneMap의 Aukerman 사진 두 장에서 같은 산책로와 개울이 다른 픽셀 위치에 나타난다. 가로 1,400 px로 줄인 사진에서 SIFT 특징의 최근접 거리비를 0.75로 제한하니 대응 후보 149쌍이 남았다. 두 사진의 기본행렬을 RANSAC 계열 방법으로 추정한 뒤, 1.5 px 기준의 기하 검증을 통과한 대응은 129쌍이었다. 이 수치는 아래 두 사진과 설정에서 얻은 결과다. [원본 사진과 이용 조건][aukerman]

<figure class="post-figure">

![같은 산책로와 개울이 보이는 공개 드론 사진 두 장. 동일하게 관측한 특징점 일곱 쌍을 번호로 표시했다.](./aukerman-feature-matches.jpg)

<figcaption>같은 번호가 대응되는 특징점이다. 검증을 통과한 대응 중 7쌍을 표시했다. OpenDroneMap, Aukerman 데이터셋. 원본 사진 축소 및 대응점 표기. <a href="https://raw.githubusercontent.com/OpenDroneMap/odm_data_aukerman/master/license.txt">CC0 1.0</a> · <a href="https://github.com/OpenDroneMap/odm_data_aukerman/tree/master/images">원본 사진</a></figcaption>
</figure>

**매칭 수와 시차**. 연속 영상에서 간격이 좁으면 매칭을 찾기 쉽지만 두 광선의 각도도 작아진다. 반대로 프레임을 너무 멀리 건너뛰면 같은 점이 화면에서 사라진다. 영상에서는 중첩이 유지되는 범위에서 프레임 간격을 정하고, 회전 구간·재방문 이미지에서 관측이 이어지는지 함께 확인한다. [COLMAP 촬영·매칭 안내][colmap-sfm]

## 카메라 자세와 삼각측량

### 초기 이미지 쌍

1. **쌍 선택**. 검증된 대응점과 시차가 충분한 두 이미지를 고른다. 위치가 거의 같은 프레임은 특징점이 잘 맞아도 깊이 추정에는 약하다.
2. **상대 자세 추정**. 내부 파라미터를 알고 있으면 대응점을 정규화하고 Essential Matrix `E = [t]× R`에서 두 카메라의 상대 회전 `R`과 이동 방향을 구할 수 있다. 단안 이미지 쌍으로 얻는 이동량에는 임의의 스케일이 남는다.
3. **삼각측량**. 두 이미지의 같은 특징점에서 각각 광선을 만든다. 광선이 만나는 부근의 위치를 3D 점으로 추정한다. 재투영 오차가 크거나 카메라 뒤에 생긴 점은 제거한다. [논문 §5][sfm-paper] · [COLMAP 희소 복원 절차][colmap-sparse]

<figure class="post-figure">

![같은 특징점을 두 카메라에서 관측하는 삼각측량 도식. 아래는 카메라 간 거리, 왼쪽은 특징점 깊이.](./triangulation.png)

<figcaption>같은 특징점을 서로 다른 위치에서 보면 두 관측 광선으로 깊이를 제약할 수 있다.</figcaption>
</figure>

두 카메라가 평행하고 이미지 행이 정렬된 경우, 같은 점의 가로 픽셀 좌표 차이를 시차 `d`로 쓸 수 있다. 예를 들어 초점거리 `f = 800 px`, 카메라 간 거리 `b = 0.20 m`, 시차 `d = 80 px`라면 깊이 `Z`는 2 m다. 일반 SfM에서는 각 카메라의 회전과 위치를 반영한 투영 행렬로 삼각측량한다. [다시점 기하 강의 자료][sfm-tutorial]

```text
Z = f × b / d = 800 × 0.20 / 80 = 2.0 m
```

### 이미지 등록

- **2D–3D 대응**. 새 사진의 특징점을 이미 복원한 3D 점과 연결한다. 같은 점을 본 이미지와 픽셀을 추적하는 트랙이 이 연결에 쓰인다.
- **카메라 자세 추정**. 대응하는 3D 점이 새 이미지의 관측 위치에 투영되도록 PnP로 위치와 방향을 구한다. RANSAC으로 어긋난 대응을 거른다.
- **점군 확장**. 새 카메라에서 추가로 관측한 특징을 다른 이미지와 매칭해 삼각측량한다. 그 결과 이후 이미지 등록에 사용할 3D 점이 늘어난다. [논문 §5][sfm-paper]

<figure class="post-figure">

![브라이턴 브런즈윅 스퀘어의 COLMAP 결과를 위에서 본 그림. 지면과 건물 주변의 희소 점 사이로 등록된 카메라가 빨간색으로 표시된다.](./brighton-sparse.webp)

<figcaption>빨간 도형은 등록된 카메라 자세를, 점은 삼각측량한 특징점의 위치를 나타낸다. <a href="https://arxiv.org/html/2304.02420v1#Ch4.F3.sf3">Joseph Rowell, 2023, 그림 4.3(c)</a>. WebP로 변환. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

이 그림에서 카메라는 광장 경로를 따라 촘촘히 배치돼 있다. 점은 이미지에서 반복 관측한 특징에 모인다. 희소 복원에서는 카메라가 여러 장 등록돼도 질감이 약하거나 가려진 표면의 점은 드문 경우가 있다. [Brighton 실험과 복원 결과][brighton]

## Bundle Adjustment

**재투영 오차**는 추정한 3D 점을 카메라에 다시 투영한 위치와 이미지에서 실제로 관측한 위치의 차이다. Bundle Adjustment(BA)는 여러 이미지의 오차가 함께 줄어들도록 카메라 자세와 3D 점을 공동으로 갱신한다. 설정에 따라 공유 초점거리나 왜곡 파라미터도 조정한다. 큰 오차에 전체 결과가 끌려가지 않도록 강건 손실을 적용할 수 있다. [Triggs 외, Bundle Adjustment 원전][ba] · [Ceres 예제][ceres]

```text
재투영 오차 = 투영 함수(카메라 자세, 내부 파라미터, 3D 점) − 관측 픽셀
```

<figure class="post-figure">

![합성 데이터에서 카메라 자세와 3D 점을 최적화하기 전후. 관측 위치와 재투영 위치 사이 간격이 7.81 px RMS에서 0.54 px RMS로 줄었다.](./bundle-adjustment.png)

<figcaption>합성 예제. 카메라 3대가 점 45개를 관측했다. 처음 두 카메라를 고정하고 세 번째 카메라 자세와 3D 점을 조정하자, 세 번째 이미지의 재투영 RMS가 7.81 px에서 0.54 px로 줄었다. 그림은 그중 15개 점을 표시한다.</figcaption>
</figure>

증분 SfM은 새 이미지와 관측점을 공유하는 일부 카메라에 국소 BA를 적용한다. 복원이 진행되면 전체 카메라와 점을 대상으로 다시 최적화한다. 픽셀 오차는 관측 일관성을 보여준다. 실제 거리 정확도는 기준 길이나 실측 점군에 정렬해 확인한다. [COLMAP 논문 §5][sfm-paper] · [좌표 정합 안내][colmap-align]

## 좌표계와 스케일

- **COLMAP의 자세**. `images.txt`의 회전 `R`과 벡터 `t`는 세계 좌표를 카메라로 옮긴다. 세계 좌표계에서 카메라 위치는 `t`가 가리키는 값과 다르며, `−Rᵀt`로 구한다. 카메라 로컬 축은 오른쪽이 `+X`, 아래가 `+Y`, 정면이 `+Z`다. [COLMAP 출력 형식][colmap-images]
- **절대 스케일**. 장면의 점과 카메라 간 거리를 모두 두 배로 늘려도 이미지상의 투영은 같다. 단안 SfM 결과를 미터로 사용하려면 실측 길이, 알려진 기준점, 또는 같은 공간의 LiDAR·오도메트리와 정렬할 수 있는 대응이 필요하다. [BA 원전 §9][ba] · [COLMAP 좌표 정합][colmap-align]
- **여러 대의 카메라**. 전후방 리그를 처리할 때는 각 카메라의 내부 파라미터, 센서 장착 위치·방향, 같은 시점에 해당하는 프레임을 맞춘다. 시야가 반대라면 각 카메라의 연속 영상에서 특징점 트랙을 확보하고, 알려진 장착 변환으로 자세를 연결할 수 있다. [COLMAP 멀티 카메라 리그][colmap-rigs]

```text
X_camera = R × X_world + t
C_world  = −Rᵀ × t
```

## COLMAP 실습

COLMAP은 사진의 특징점과 대응을 SQLite 데이터베이스에 기록하고, 이를 이용해 카메라 자세와 희소 점군을 저장한다. GUI에서 실행할 때도 **특징점 추출 → 이미지 쌍 매칭 → 희소 복원** 순서다. `./sfm-run/images/`에 사진을 넣은 뒤, 적은 수의 이미지에 대해 아래 명령을 실행할 수 있다. [COLMAP GUI 튜토리얼][colmap-sfm] · [COLMAP CLI][colmap-cli]

```bash
scene=./sfm-run
mkdir -p "$scene/sparse"

colmap feature_extractor \
  --database_path "$scene/database.db" \
  --image_path "$scene/images"

colmap exhaustive_matcher \
  --database_path "$scene/database.db"

colmap mapper \
  --database_path "$scene/database.db" \
  --image_path "$scene/images" \
  --output_path "$scene/sparse"
```

특징점 추출기는 이미지별 특징점과 기술자를 `database.db`에 쓴다. 매칭 단계는 후보를 `matches`에 저장하고, 기하 검증 정보는 `two_view_geometries`에 저장한다. `mapper`는 검증된 대응을 써서 관측이 이어지는 사진을 등록하고 점을 삼각측량한다. 사진 수가 적으면 전수 매칭을, 연속 프레임이면 인접 순서 위주인 순차 매칭을 선택할 수 있다. [COLMAP 데이터베이스][colmap-db] · [매칭 방식][colmap-match]

### 희소 모델 파일

- **`cameras.bin`**. 카메라 모델과 내부 파라미터.
- **`images.bin`**. 등록된 이미지별 자세와 2D 관측.
- **`points3D.bin`**. 3D 점의 위치, 색, 재투영 오차, 관측 트랙.
- **`rigs.bin`·`frames.bin`**. 다중 센서 구성이나 프레임 단위의 등록을 표현하는 리그·프레임 정보. 기존 모델을 읽을 때는 이 두 파일을 생략한 형식도 지원한다. [COLMAP 파일 형식][colmap-format]

예를 들어 `sparse/0/`에 첫 번째 모델이 만들어진다. 사진 묶음 사이에 대응점이 부족하면 여러 하위 폴더로 모델이 나뉠 수 있다. 실습에는 COLMAP이 공개한 South Building 사진으로 같은 절차를 따라갈 수 있다. [COLMAP 파일 형식][colmap-format] · [공개 예제 데이터][colmap-data]

자세와 특징점 트랙을 직접 읽으려면 결과를 텍스트로 변환한다. `images.txt`에는 각 이미지의 회전·이동과 픽셀 관측이, `points3D.txt`에는 3D 점별 좌표와 관측한 이미지 ID가 들어간다. 카메라 자세만 추출할 때도 이 형식으로 좌표계와 등록 여부를 확인할 수 있다. [COLMAP 모델 변환과 텍스트 형식][colmap-cli] · [파일 필드][colmap-format]

```bash
mkdir -p "$scene/sparse-text"
colmap model_converter \
  --input_path "$scene/sparse/0" \
  --output_path "$scene/sparse-text" \
  --output_type TXT
```

### 복원 통계

모델을 열기 전에 `model_analyzer`로 등록된 이미지 수, 3D 점 수, 평균 트랙 길이와 재투영 오차를 확인할 수 있다. 여러 모델이 나오면 각각의 카메라 배치를 비교해 사용할 장면을 고른다. [COLMAP model_analyzer][colmap-analyzer]

```bash
colmap model_analyzer --path "$scene/sparse/0"
```

Aukerman 공개 드론 사진 `DSC00234.JPG`부터 `DSC00243.JPG`까지 10장을 1,600 × 1,200 px로 줄여 PyCOLMAP 4.2.1에서 시험했다. `SIMPLE_RADIAL` 카메라 하나를 공유하고 CPU에서 특징점을 추출해 전수 매칭과 증분 복원을 실행했다. 아래는 이 입력과 설정의 결과다. [공개 사진][aukerman] · [COLMAP 4.2.1][colmap-release]

<figure class="post-figure">

![같은 COLMAP 실습에 넣은 드론 사진 두 장. 왼쪽에는 연못과 산책로가 있고, 오른쪽에는 풀밭과 나무 경계가 보인다.](./aukerman-colmap-inputs.webp)

<figcaption>실습에 사용한 드론 사진. 왼쪽 DSC00235는 모델 0, 오른쪽 DSC00242는 모델 1에 등록됐다. 두 사진을 축소해 나란히 배치했다. <a href="https://github.com/OpenDroneMap/odm_data_aukerman/blob/master/images/DSC00235.JPG">OpenDroneMap, Aukerman 왼쪽 원본</a> · <a href="https://github.com/OpenDroneMap/odm_data_aukerman/blob/master/images/DSC00242.JPG">오른쪽 원본</a> · <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a></figcaption>
</figure>

| 모델 | 등록 이미지 | 희소 3D 점 | 평균 트랙 길이 | 평균 재투영 오차 |
| --- | ---: | ---: | ---: | ---: |
| `sparse/0` | 6장 | 598점 | 3.17 | 0.27 px |
| `sparse/1` | 5장 | 217점 | 3.06 | 0.30 px |

두 모델에는 `DSC00239.JPG`가 공통으로 등록됐다. 평균 재투영 오차는 각 모델 안에서 관측과 복원이 얼마나 잘 맞는지 보여준다. 두 결과를 하나의 장면으로 쓰려면 양쪽 구간에서 함께 보이는 지형을 담은 사진을 보충하고 복원을 다시 확인한다.

<figure class="post-figure">

![두 희소 모델에 공통으로 등록된 드론 사진. 풀밭을 가로지르는 산책로와 나무 옆 도로가 함께 찍혀 있다.](./aukerman-colmap-shared-frame.webp)

<figcaption>두 모델에 공통으로 들어간 드론 사진 DSC00239. 실습에 쓴 사진을 축소했다. <a href="https://github.com/OpenDroneMap/odm_data_aukerman/blob/master/images/DSC00239.JPG">OpenDroneMap, Aukerman 원본</a> · <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a></figcaption>
</figure>

## 결과 점검

| 확인할 항목 | 해석 |
| --- | --- |
| **등록된 이미지 수** | 빠진 이미지가 특정 위치에 몰렸다면 그 구간의 사진 겹침, 흔들림, 반복 무늬를 확인 |
| **카메라 궤적과 점군 배치** | 실제 촬영 순서와 배치를 비교. 한 장면이 여러 덩어리로 나뉘면 서로 연결할 수 있는 이미지가 있는지 확인 |
| **트랙 길이와 재투영 오차** | 같은 특징을 여러 시점에서 일관되게 봤는지 확인. 이동 거리가 짧거나 제자리 회전 위주라면 오차가 작아도 깊이가 불안정할 수 있음 |

- **반복 무늬에서 점이 겹침**. 창문이나 복도처럼 비슷한 무늬가 반복되면 잘못된 대응 여러 개가 한 기하 모델에 들어갈 수 있다. 서로 먼 프레임이 어떻게 연결됐는지와 3D 점의 재투영을 함께 본다.
- **경로 중간에서 모델이 나뉨**. 새 이미지가 이미 복원된 3D 점을 충분히 관측하는지 확인한다. 흔들림이 심한 구간 뒤에 같은 특징을 볼 수 있는 프레임이 남아 있다면 이미지 쌍을 추가로 검증할 수 있다. [COLMAP 매칭 방식][colmap-match]

<figure class="post-figure">

![동일한 브라이턴 이미지로 계산한 두 복원. 왼쪽은 광장 양쪽이 하나로 겹치고, 오른쪽은 광장 양쪽이 나뉘어 있다.](./brighton-matching-failure.webp)

<figcaption>같은 입력 이미지로 계산한 두 결과. 왼쪽 복원에서는 반복적인 건물 외관이 잘못 매칭돼 광장 양쪽이 한쪽으로 합쳐졌다. <a href="https://arxiv.org/html/2304.02420v1#Ch1.F1">Joseph Rowell, 2023, 그림 1.1(a–b)</a>. 도판 두 개를 나란히 배치하고 제목 추가. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

## 다음 단계

- **밀집 점군과 메시**. Multi-View Stereo는 SfM이 추정한 카메라 자세로 이미지 간 깊이를 계산하고, 여러 깊이 지도를 융합한다. 이어서 표면 메시를 추출할 수 있다. [COLMAP 밀집 복원][colmap-dense]
- **정사영상**. 드론 매핑에서는 여러 사진을 복원한 표면에 투영해 시점과 지형에 따른 왜곡을 보정하고, 하나의 위에서 내려다본 영상으로 합성한다.
- **새 시점 합성**. NeRF는 카메라 자세로 픽셀 광선을 만들고, 3D Gaussian Splatting은 희소 점에 가우시안을 초기 배치한 뒤 카메라 자세로 렌더링한다. [NeRF 글][nerf-blog] · [3D Gaussian Splatting 글][gs-blog]

<figure class="post-figure">

![Aukerman 드론 데이터셋의 정사영상. 여러 사진에서 부분적으로 보였던 산책로와 수계를 하나의 위에서 본 영상으로 합쳤다.](./aukerman-orthomosaic.webp)

<figcaption>위 특징점 매칭에 사용한 사진들이 포함된 Aukerman 데이터셋의 최종 정사영상. <a href="https://github.com/OpenDroneMap/odm_data_aukerman">OpenDroneMap 공개 예제</a>. WebP로 변환. <a href="https://raw.githubusercontent.com/OpenDroneMap/odm_data_aukerman/master/license.txt">CC0 1.0</a></figcaption>
</figure>

[sfm-paper]: https://openaccess.thecvf.com/content_cvpr_2016/html/Schonberger_Structure-From-Motion_Revisited_CVPR_2016_paper.html
[sfm-tutorial]: https://demuc.de/tutorials/cvpr2017/
[colmap-sfm]: https://colmap.github.io/tutorial.html#structure-from-motion
[colmap-sparse]: https://colmap.github.io/tutorial.html#sparse-reconstruction
[colmap-match]: https://colmap.github.io/tutorial.html#feature-matching-and-geometric-verification
[colmap-dense]: https://colmap.github.io/tutorial.html#dense-reconstruction
[colmap-format]: https://colmap.github.io/format.html
[colmap-images]: https://colmap.github.io/format.html#images-txt
[colmap-align]: https://colmap.github.io/faq.html#geo-registration
[colmap-rigs]: https://colmap.github.io/rigs.html#workflow
[colmap-cli]: https://colmap.github.io/cli.html#example
[colmap-data]: https://colmap.github.io/datasets.html
[ba]: https://thoth.inrialpes.fr/people/triggs/pubs/Triggs-hdr-papers.pdf
[ceres]: https://raw.githubusercontent.com/ceres-solver/ceres-solver/master/docs/source/nnls_tutorial.rst
[aukerman]: https://github.com/OpenDroneMap/odm_data_aukerman
[brighton]: https://arxiv.org/html/2304.02420v1
[nerf-blog]: https://yoojuno.github.io/blog/nerf/
[gs-blog]: https://yoojuno.github.io/blog/gaussian-splatting/
[colmap-db]: https://colmap.github.io/database.html
[colmap-analyzer]: https://github.com/colmap/colmap/blob/4.2.1/src/colmap/exe/model.cc#L420-L453
[colmap-release]: https://github.com/colmap/colmap/releases/tag/4.2.1
