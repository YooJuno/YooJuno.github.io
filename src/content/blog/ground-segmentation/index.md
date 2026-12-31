---
title: "Ground Segmentation"
slug: "ground-segmentation"
date: "2026-12-31"
createdAt: "2026-12-31T18:40:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - Ground Segmentation
  - Patchwork
  - Patchwork++
  - SemanticKITTI
summary: "LiDAR 포인트별 지면 판정 기준과 Patchwork의 국소 평면 추정. 공개 스캔 6개에서 Patchwork와 Patchwork++의 판정이 달라진 위치를 비교했다."
---

**Ground Segmentation**은 LiDAR 포인트 클라우드에서 지면에 속하는 점을 분리한다. 경사가 바뀌는 도로에서는 같은 높이의 점도 주변 노면의 기울기와 위치에 따라 판정이 달라진다.

<dl class="algorithm-io">
<dt>분류</dt><dd>LiDAR · 포인트 단위 이진 분류</dd>
<dt>입력</dt><dd>3D 좌표(X, Y, Z). 방식에 따라 반사 강도와 센서 장착 높이 사용</dd>
<dt>출력</dt><dd>포인트별 Ground / Non-ground 레이블 또는 원본 인덱스</dd>
</dl>

## 지면 모델

로컬 평면의 단위 법선을 **n**, 평면 위 기준점을 **q**로 두면 포인트 **p**와 평면 사이의 수직 거리는 `|nᵀ(p − q)|`다. 하나의 평면으로 오르막과 평지를 동시에 맞추면 경사가 바뀌는 지점에서 지면까지의 거리가 커진다. 이때 거리 임계값을 키우면 낮은 장애물까지 지면에 포함될 수 있다.

<div class="post-compact-table">

| 방법 | 지면을 추정하는 단위 |
| --- | --- |
| [RANSAC][ransac] | 평면 후보마다 거리 조건을 만족하는 점을 세고 가장 많은 점이 지지하는 평면을 선택 |
| [LineFit][linefit] | 방위각별로 거리와 높이를 나타낸 단면에서 여러 직선을 연결 |
| [Patchwork][pw] | 거리에 따라 크기가 다른 극좌표 패치마다 평면을 추정 |
| [GSeg3D](/blog/lidar-ground-segmentation/#3-gseg3d-논문과-구현) | 3D 격자에서 국소 경사와 이웃 셀의 연결성을 검사 |
| [FugSeg](/blog/lidar-ground-segmentation/#4-fugseg-논문과-구현) | 극좌표 격자에서 측정 불확실성을 반영해 경사를 판정하고 지면 높이를 보간 |
| [GndNet][gndnet] | Pillar 특징과 2D CNN으로 격자별 지면 높이를 추정 |

</div>

## Patchwork

1. **Concentric Zone Model** — 스캔을 거리 구간으로 나누고 각 구간을 동심원과 방위각으로 분할한다. 포인트가 드문 원거리에서는 패치 면적을 넓힌다.
2. **Region-wise Ground Plane Fitting** — 패치에서 높이가 낮은 점을 초기 후보로 고른다. 후보의 공분산에서 가장 작은 고윳값에 대응하는 방향을 법선으로 두고 평면 추정과 후보 갱신을 반복한다.
3. **Ground Likelihood Estimation** — 추정한 평면의 기울기, 높이, 평탄도를 검사해 지면으로 채택할지 결정한다.

<figure class="post-figure">

![균일 극좌표 격자와 Patchwork의 거리별 격자, 측정 거리의 누적 분포](./concentric-zones.png)

<figcaption>왼쪽의 균일 격자와 달리 가운데 CZM은 거리에 따라 패치의 크기를 바꾼다. 오른쪽은 측정 거리의 누적 분포로 빨간색이 지면 포인트다. <a href="https://arxiv.org/pdf/2108.05560#page=3">Lim 외, 2021, 그림 2</a></figcaption>
</figure>

## Patchwork++

펜스와 노면이 한 패치에 포함되면 펜스 하단의 점도 초기 후보가 된다. 수직면을 따라 평면이 추정되면 실제 노면이 지면 후보에서 빠진다.

[Patchwork++][ppp]의 **R-VPF**는 수직면에 해당하는 점을 먼저 분리하고 남은 점으로 국소 평면을 다시 추정한다.

<figure class="post-figure">

![펜스 옆 지면의 정답 레이블과 수직면 제거 전후의 지면 분류](./vertical-filter.png)

<figcaption>SemanticKITTI 10번 시퀀스. (a)의 주황색이 펜스다. (b)에서 지면을 놓친 파란 영역이 수직면을 먼저 분리한 (c)에서는 초록색으로 바뀐다. <a href="https://arxiv.org/pdf/2207.11919#page=7">Lee 외, 2022, 그림 9</a></figcaption>
</figure>

- **RNR** — 하단 레이저에서 높이와 반사 강도가 모두 임계값보다 낮은 점을 반사 잡음으로 분리한다.
- **A-GLE** — 이전에 채택한 지면 패치의 높이와 평탄도 분포로 거리 구간별 임계값을 갱신한다.
- **TGR** — 누적 통계로 계산한 평탄도 기준을 통과하지 못한 패치를 현재 스캔의 같은 거리 구간에서 얻은 지면 통계로 다시 검사한다.

<figure class="post-figure post-figure--diagram">

![두 도로 장면에서 TGR이 지면으로 복구한 부분을 청록색으로 표시한 결과](./ground-revert.png)

<figcaption>청록색은 TGR에서 지면으로 다시 분류한 점이다. 왼쪽은 SemanticKITTI 00번, 오른쪽은 09번 시퀀스다. <a href="https://arxiv.org/pdf/2207.11919#page=7">Lee 외, 2022, 그림 11</a></figcaption>
</figure>

## SemanticKITTI 평가

[Lee 외, IROS 2022, 표 I][metrics]는 지면을 양성으로 두고 평가했다. Road, Parking, Sidewalk, Other Ground, Lane Marking, Terrain이 지면에 해당한다. Vegetation은 입력에 포함하고 지표 계산에서 제외했다.

<div class="post-compact-table">

| 방법 | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| RANSAC | 89.87% | 93.97% | 91.83% |
| LineFit | 98.26% | 87.88% | 92.75% |
| Patchwork | 94.23% | 97.62% | 95.88% |
| Patchwork++ (TGR 제외) | 94.98% | 97.64% | 96.28% |
| Patchwork++ | 94.92% | 98.18% | 96.51% |

</div>

TGR을 켜면 Recall은 0.54%p 올라가고 Precision은 0.06%p 내려간다. 놓쳤던 지면을 더 많이 복구하면서 비지면을 지면에 포함하는 비율도 소폭 늘었다.

<figure class="post-figure">

![SemanticKITTI 네 장면의 LineFit, RANSAC, CascadedSeg, Patchwork, Patchwork++ 지면 분할 결과](./semantic-kitti.png)

<figcaption>초록색은 지면을 맞힌 점, 빨간색은 지면으로 잘못 분류한 점, 파란색은 놓친 지면이다. (c)와 (d)에서 마지막 두 행을 비교하면 Patchwork++의 파란 영역이 더 작다. <a href="https://arxiv.org/pdf/2207.11919#page=6">Lee 외, 2022, 그림 8</a></figcaption>
</figure>

## 동일 스캔 비교

[공식 예제][samples]의 `000000.bin`부터 `000005.bin`까지 순서대로 처리했다. 두 방법이 모두 판정한 **745,552점 중 12,149점(1.63%)**에서 결과가 달랐다. 예제에는 정답 레이블이 없어 어느 쪽이 맞았는지는 알 수 없다.

<figure class="post-figure">

![두 번째 스캔을 위에서 본 XY 평면. 주황색과 파란색으로 두 알고리즘의 판정이 다른 점을 표시했다.](./disagreement.png)

<figcaption>000001.bin · 주황색은 Patchwork만, 파란색은 Patchwork++만 지면으로 분류한 점이다. 검은 사각형은 아래 단면의 위치다. <a href="https://github.com/url-kaist/patchwork-plusplus/blob/3e6903a1d5537a4cc2ace897b0bbb98a92d6014c/data/000001.bin">KAIST, 원본 스캔</a></figcaption>
</figure>

사각형 안의 1,988점을 X–Z 평면에 투영했다. Patchwork는 하단 196점을 지면으로 분류했다. 이 점들의 Z 중앙값은 센서 기준 −0.61 m다. Patchwork++는 같은 영역의 모든 점을 비지면으로 분류했다.

<figure class="post-figure">

![선택한 영역의 X–Z 단면. 왼쪽 하단의 주황색 점 196개가 오른쪽에서는 모두 회색으로 바뀐다.](./section.png)

<figcaption>센서 좌표계에서 3 ≤ X &lt; 6 m, −12 ≤ Y &lt; −9 m인 구간. 주황색은 지면, 회색은 비지면이다. <a href="https://github.com/url-kaist/patchwork-plusplus/tree/3e6903a1d5537a4cc2ace897b0bbb98a92d6014c/data">공개 예제 데이터</a></figcaption>
</figure>

### 포인트 집계

<div class="post-compact-table">

| 행은 Patchwork, 열은 Patchwork++ | Ground | Non-ground |
| --- | ---: | ---: |
| Ground | 420,350 | 9,287 |
| Non-ground | 2,862 | 313,053 |

</div>

Patchwork는 입력 745,811점 중 259점을 두 출력 인덱스 목록에서 모두 생략했다. 이 점들은 집계에서 제외했다. 두 구현의 기본 설정을 사용했으므로 결과에는 평면 추정 방식과 임계값 설정의 차이가 함께 반영됐다.

### 재현

[실험 코드와 프레임별 집계표](/content/downloads/blog/ground-segmentation/example.zip) · [pypatchworkpp 1.4.1][python]

Python 3.12에서 압축을 풀고 아래 명령을 실행한다. 첫 실행 시 공개 스캔 6개(약 12 MB)를 내려받아 파일별 SHA-256을 확인한다.

```bash
python -m pip install -r requirements.txt
python compare.py data --download --plot
```

각 알고리즘의 인스턴스는 첫 스캔에서 한 번만 생성한다. 반환된 인덱스로 원본 XYZ와 출력 좌표가 일치하는지 확인하고, 같은 인덱스의 판정을 `counts.csv`에 집계한다. 두 그림은 `disagreement.png`와 `section.png`로 저장된다.

## 후속 처리

- **[Point Cloud Clustering](/blog/lidar-point-cloud-clustering/)** — 지면이 남으면 떨어진 두 물체가 바닥의 점을 통해 하나의 클러스터로 연결될 수 있다.
- **[Nav2 Ground Consistency Layer](/blog/nav2-navigation-study/#34-ground-consistency-layer)** — 지면과 비지면 관측을 누적해 로컬 코스트맵을 갱신한다. 스캔이 닿지 않은 영역은 별도로 관리한다.

[ransac]: https://pointclouds.org/documentation/tutorials/planar_segmentation.html
[linefit]: https://github.com/lorenwel/linefit_ground_segmentation
[pw]: https://arxiv.org/abs/2108.05560
[ppp]: https://arxiv.org/abs/2207.11919
[gndnet]: https://github.com/anshulpaigwar/GndNet
[metrics]: https://arxiv.org/pdf/2207.11919#page=6
[samples]: https://github.com/url-kaist/patchwork-plusplus/tree/3e6903a1d5537a4cc2ace897b0bbb98a92d6014c/data
[python]: https://pypi.org/project/pypatchworkpp/1.4.1/
