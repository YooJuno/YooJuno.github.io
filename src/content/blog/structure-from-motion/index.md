---
title: "SfM (Structure from Motion)"
slug: "structure-from-motion"
date: "2026-12-02"
createdAt: "2026-12-02T10:05:17+09:00"
updated: "2026-12-31"
category: "Reconstruction"
tags:
  - SfM
  - COLMAP
  - Camera Pose
  - Bundle Adjustment
summary: "COLMAP으로 드론 사진 10장을 복원한 결과. 특징점 매칭, 삼각측량, Bundle Adjustment와 분리된 두 모델의 공통 관측."
---

**Structure from Motion(SfM)**은 여러 사진에 공통으로 나타나는 특징점을 이용해 카메라의 위치와 회전, 특징점의 3D 좌표를 함께 추정한다. [Schönberger·Frahm, CVPR 2016][sfm-paper]

[OpenDroneMap의 Aukerman 드론 사진][aukerman] 10장을 COLMAP에 입력한 결과, 두 개의 희소 모델 `sparse/0`과 `sparse/1`이 생성됐다. 아래 사진은 각 모델에 등록된 영상이다.

<figure class="post-figure">

![같은 COLMAP 실습에 넣은 드론 사진 두 장. 왼쪽에는 연못과 산책로가 있고, 오른쪽에는 풀밭과 나무 경계가 보인다.](./aukerman-colmap-inputs.webp)

<figcaption>실습에 사용한 드론 사진. 왼쪽 DSC00235는 모델 0, 오른쪽 DSC00242는 모델 1에 등록됐다. 두 사진을 축소해 나란히 배치했다. <a href="https://github.com/OpenDroneMap/odm_data_aukerman/blob/master/images/DSC00235.JPG">OpenDroneMap, Aukerman 왼쪽 원본</a> · <a href="https://github.com/OpenDroneMap/odm_data_aukerman/blob/master/images/DSC00242.JPG">오른쪽 원본</a> · <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a></figcaption>
</figure>

<div id="산책로의-같은-지점-찾기" class="post-heading-anchor" aria-hidden="true"></div>

## 특징점 매칭

두 영상에서 같은 지점으로 확인된 대응점 7쌍을 표시했다. 산책로의 경계와 개울의 굴곡을 따라 같은 번호가 나타난다.

<figure class="post-figure">

![같은 산책로와 개울이 보이는 공개 드론 사진 두 장. 동일하게 관측한 특징점 일곱 쌍을 번호로 표시했다.](./aukerman-feature-matches.jpg)

<figcaption>같은 번호가 대응되는 특징점이다. 검증을 통과한 대응 중 7쌍을 표시했다. OpenDroneMap, Aukerman 데이터셋. 원본 사진 축소 및 대응점 표기. <a href="https://raw.githubusercontent.com/OpenDroneMap/odm_data_aukerman/master/license.txt">CC0 1.0</a> · <a href="https://github.com/OpenDroneMap/odm_data_aukerman/tree/master/images">원본 사진</a></figcaption>
</figure>

SIFT descriptor는 특징점 주변의 밝기 기울기 분포를 나타낸다. 두 영상에서 descriptor 간 거리가 가장 짧은 후보를 찾고, 두 번째 후보와의 거리 비율로 모호한 대응을 거른다.

위의 두 장으로 따로 해 본 매칭 실험에서는 사진을 가로 1,400 px로 줄이고, 가장 가까운 두 후보까지의 거리 비를 0.75로 제한했다. 149쌍이 남았다. 잔디나 나뭇잎처럼 비슷한 무늬가 많은 곳에서는 아직 엉뚱한 짝이 섞일 수 있다.

한 영상의 특징점에 대응하는 다른 영상의 점은 에피폴라 선 위에 있어야 한다. RANSAC으로 두 영상의 기하 관계를 추정하고 허용 오차를 1.5 px로 설정한 결과, 149쌍 중 129쌍이 남았다. [COLMAP의 매칭과 기하 검증][colmap-match]

<div id="두-광선이-만나는-곳" class="post-heading-anchor" aria-hidden="true"></div>

## 삼각측량

두 사진에 같은 점이 잡히면 각 카메라에서 그 점을 향해 광선을 하나씩 그릴 수 있다. 두 광선이 만나는 곳을 구하는 과정이 삼각측량이다. 실제 측정에서는 광선이 조금씩 빗나가기 때문에 두 관측을 함께 설명하는 위치를 추정한다.

<figure class="post-figure">

![같은 특징점을 두 카메라에서 관측하는 삼각측량 도식. 아래는 카메라 간 거리, 왼쪽은 특징점 깊이.](./triangulation.png)

<figcaption>같은 특징점을 서로 다른 위치에서 보면 두 관측 광선으로 깊이를 제약할 수 있다.</figcaption>
</figure>

정렬된 스테레오 영상에서 두 카메라의 간격이 20 cm, 초점거리가 800 px, 같은 특징점의 시차가 80 px이면 깊이는 2 m다. [다시점 기하 강의][sfm-tutorial]

```text
깊이 Z = 초점거리 f × 카메라 간격 b / 시차 d
       = 800 × 0.20 / 80 = 2.00 m
```

여기서 시차를 1 px 작게 읽어도 깊이는 약 2.03 m다. 같은 장비로 20 m 앞을 찍으면 시차가 8 px로 줄어든다. 이번에는 1 px만 작게 읽어도 `160 / 7 ≈ 22.86 m`가 된다. 제자리에서 방향만 돌려 찍거나 간격이 지나치게 좁은 사진으로는 깊이를 구하기 어려운 이유다.

드론 사진에는 위 예시처럼 고정된 20 cm 간격이 주어지지 않는다. 카메라 내부 파라미터를 안다면 두 사진의 대응으로 상대 회전과 이동 방향을 먼저 구할 수 있다. 이동한 거리를 미터 단위로 정하려면 현장에서 잰 길이나 위치를 아는 기준점이 추가로 필요하다. 점과 카메라 사이의 거리를 모두 두 배로 늘려도 사진 속 위치는 그대로이기 때문이다. [COLMAP의 좌표 정합][colmap-align]

<div id="세-번째-사진부터-달라지는-일" class="post-heading-anchor" aria-hidden="true"></div>

## 영상 등록과 Bundle Adjustment

<figure class="post-figure">

![증분 SfM에서 초기화와 영상 등록, 삼각측량, Bundle Adjustment를 반복하는 구조](./colmap.png)

<figcaption>초록색은 사진 간 대응점 탐색과 기하 검증이다. 파란색 구간에서는 새 사진을 등록할 때마다 3D 점과 카메라 자세를 갱신한다. <a href="https://demuc.de/papers/schoenberger2016sfm.pdf#page=2">Schönberger·Frahm, 2016, 그림 2</a></figcaption>
</figure>

처음 두 사진으로 산책로에 3D 점을 만들었다면, 세 번째 사진에서는 이미 위치를 아는 점이 어디에 찍혔는지 찾을 수 있다. 3D 점과 새 사진의 픽셀을 이용해 카메라 위치와 방향을 푸는 방법이 PnP다. 사진이 등록되면 새로 겹치는 부분에도 점을 만든다. 한 점을 어느 사진의 어느 픽셀에서 봤는지 모은 기록을 **트랙**이라고 한다. [COLMAP 희소 복원][colmap-sparse]

이제 복원한 점을 다시 각 사진에 그려 보면, 처음 찾았던 픽셀과 조금씩 어긋난다. 이 차이가 **재투영 오차**다. 번들 조정(Bundle Adjustment)은 여러 사진의 오차가 함께 줄도록 카메라 자세와 점의 위치를 조정한다. [번들 조정 원전][ba] · [Ceres 예제][ceres]

<figure class="post-figure">

![합성 데이터에서 카메라 자세와 3D 점을 최적화하기 전후. 관측 위치와 재투영 위치 사이 간격이 7.81 px RMS에서 0.54 px RMS로 줄었다.](./bundle-adjustment.png)

<figcaption>합성 예제. 카메라 3대가 점 45개를 관측했다. 처음 두 카메라를 고정하고 세 번째 카메라 자세와 3D 점을 조정하자, 세 번째 이미지의 재투영 RMS가 7.81 px에서 0.54 px로 줄었다. 그림은 그중 15개 점을 표시한다.</figcaption>
</figure>

그림은 원리를 보이기 위해 만든 합성 예제다. 원과 ×가 겹칠수록 한 장 안의 관측을 잘 설명한다. 처음 공원 사진 열 장의 결과를 볼 때는 여기에 한 가지를 더 확인해야 한다. **서로 다른 촬영 구간을 잇는 관측이 얼마나 남았을까?**

<figure class="post-figure">

![베를린 젠다르멘마르크트 광장의 Bundler와 COLMAP 복원 결과](./berlin.jpg)

<figcaption>같은 광장의 사진을 Bundler(왼쪽)와 COLMAP(오른쪽)으로 복원했다. 오른쪽의 빨간 표시는 복원에 등록된 카메라 위치다. <a href="https://demuc.de/papers/schoenberger2016sfm.pdf#page=8">Schönberger·Frahm, 2016, 그림 9</a></figcaption>
</figure>

<div id="열-장이-두-묶음으로-갈린-이유" class="post-heading-anchor" aria-hidden="true"></div>

## 희소 모델 분리

Aukerman 공개 드론 사진 `DSC00234.JPG`부터 `DSC00243.JPG`까지 10장을 1,600 × 1,200 px로 줄여 PyCOLMAP 4.2.1에서 시험했다. `SIMPLE_RADIAL` 카메라 하나를 공유하고 CPU에서 특징점을 추출해 전수 매칭과 증분 복원을 실행했다. 아래는 이 입력과 설정의 결과다. [공개 사진][aukerman] · [COLMAP 4.2.1][colmap-release]

<div class="post-compact-table">

| 모델 | 사진 | 3D 점 | 평균 트랙 길이 | 평균 재투영 오차 |
| --- | ---: | ---: | ---: | ---: |
| 0 | 6장 | 598점 | 3.17 | 0.27 px |
| 1 | 5장 | 217점 | 3.06 | 0.30 px |

</div>

등록된 이미지 수를 더하면 열한 장이다. 파일명을 대조해 보니 `DSC00239.JPG` 한 장이 양쪽에 들어 있었다.

<figure class="post-figure">

![두 희소 모델에 공통으로 등록된 드론 사진. 풀밭을 가로지르는 산책로와 나무 옆 도로가 함께 찍혀 있다.](./aukerman-colmap-shared-frame.webp)

<figcaption>두 모델에 공통으로 들어간 드론 사진 DSC00239. 실습에 쓴 사진을 축소했다. <a href="https://github.com/OpenDroneMap/odm_data_aukerman/blob/master/images/DSC00239.JPG">OpenDroneMap, Aukerman 원본</a> · <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a></figcaption>
</figure>

두 모델을 하나로 합칠 때 이 사진의 카메라 위치와 방향을 겹쳐 놓을 수는 있다. 그런데 한 모델을 그 카메라 중심으로 두 배 확대해도 이 사진에서는 차이를 알아차리기 어렵다. 공유하는 카메라 한 대의 자세만으로는 두 모델의 상대적인 크기까지 정할 수 없다.

표의 0.27 px와 0.30 px는 **각 묶음 안에서** 계산한 평균이다. 이 수치만으로 두 묶음이 연결됐는지, 정확히 어느 대응이 끊겼는지는 알 수 없다. 다시 촬영한다면 `DSC00239.JPG` 앞뒤에서 산책로와 개울이 함께 보이는 사선 사진을 보충하겠다. 다시 복원한 다음 양쪽 구간을 모두 관측한 3D 점이 생겼는지부터 확인할 수 있다.

## COLMAP 실습

`./sfm-run/images/`에 사진을 넣는다. 아래는 사진 수가 적을 때 모든 사진 쌍을 비교하는 기본 명령이다. 위 통계는 PyCOLMAP의 별도 설정으로 얻었으므로 기본 명령의 결과는 달라질 수 있다. [COLMAP 명령줄 사용법][colmap-cli]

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

`database.db`에서 `matches`는 대응 후보, `two_view_geometries`는 기하 검증 결과를 담는다. `mapper`가 등록한 사진과 점은 `sparse` 아래 모델별로 나뉜다. [데이터베이스 구조][colmap-db]

```bash
for model in "$scene"/sparse/*; do
  [ -d "$model" ] && colmap model_analyzer --path "$model"
done

mkdir -p "$scene/sparse-text"
colmap model_converter \
  --input_path "$scene/sparse/0" \
  --output_path "$scene/sparse-text" \
  --output_type TXT
```

[모델 통계][colmap-analyzer]에서 이미지 수와 트랙 길이를 먼저 비교한다. 모델 0을 텍스트로 바꾼 뒤에는 `images.txt`에서 사진 이름과 자세를, `points3D.txt`에서 각 점을 관측한 이미지 ID를 찾을 수 있다. 다른 모델도 출력 폴더 이름을 바꿔 변환하면 공통 사진을 대조할 수 있다.

한 가지 헷갈리기 쉬운 부분이 있다. [COLMAP의 자세][colmap-images]는 세계 좌표를 카메라 좌표로 옮기는 변환이다. 카메라 위치를 지도에 그리려면 카메라 좌표가 0이 되는 세계 좌표 `C`를 구한다.

```text
X_camera = R × X_world + t
C_world  = −Rᵀ × t
```

여기까지가 촬영 위치와 희소 점을 복원하는 과정이다. 풀밭과 산책로를 촘촘한 표면으로 만들려면 [다시점 스테레오][colmap-dense]로 깊이를 구할 수 있다. 촬영하지 않은 위치에서 공원이 어떻게 보일지 합성하고 싶다면 이 카메라 자세를 [NeRF][nerf-blog]나 [3D Gaussian Splatting][gs-blog]의 입력으로 쓴다.

[sfm-paper]: https://openaccess.thecvf.com/content_cvpr_2016/html/Schonberger_Structure-From-Motion_Revisited_CVPR_2016_paper.html
[sfm-tutorial]: https://demuc.de/tutorials/cvpr2017/
[colmap-sparse]: https://colmap.github.io/tutorial.html#sparse-reconstruction
[colmap-match]: https://colmap.github.io/tutorial.html#feature-matching-and-geometric-verification
[colmap-dense]: https://colmap.github.io/tutorial.html#dense-reconstruction
[colmap-images]: https://colmap.github.io/format.html#images-txt
[colmap-align]: https://colmap.github.io/faq.html#geo-registration
[colmap-cli]: https://colmap.github.io/cli.html#example
[ba]: https://thoth.inrialpes.fr/people/triggs/pubs/Triggs-hdr-papers.pdf
[ceres]: https://raw.githubusercontent.com/ceres-solver/ceres-solver/master/docs/source/nnls_tutorial.rst
[aukerman]: https://github.com/OpenDroneMap/odm_data_aukerman
[nerf-blog]: https://yoojuno.github.io/blog/nerf/
[gs-blog]: https://yoojuno.github.io/blog/gaussian-splatting/
[colmap-db]: https://colmap.github.io/database.html
[colmap-analyzer]: https://github.com/colmap/colmap/blob/4.2.1/src/colmap/exe/model.cc#L420-L453
[colmap-release]: https://github.com/colmap/colmap/releases/tag/4.2.1
