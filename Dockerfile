# Step 1: Base Image
FROM ubuntu:22.04

# Step 2: Basic Tools (Git yahan add kar diya hai)
RUN apt-get update && apt-get install -y \
    curl \
    git \
    sudo \
    build-essential \
    libssl-dev \
    libyaml-dev \
    libreadline-dev \
    zlib1g-dev \
    libsqlite3-dev \
    gnupg2 \
    procps

# Step 3: Node.js Install (Rails ke liye zaroori hai)
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && npm install --global yarn

# Step 4: Abhishek user banana aur power dena
RUN useradd -m -s /bin/bash abhishek \
    && echo "abhishek ALL=(ALL) NOPASSWD:ALL" >> /etc/sudoers

# Step 5: Switch to Abhishek
USER abhishek
WORKDIR /home/abhishek

# Step 6: RVM Keys aur Installation
RUN gpg2 --keyserver hkp://keyserver.ubuntu.com --recv-keys 409B6B1796C275462A1703113804BB82D39DC0E3 7D2BAF1CF37B13E2069D6956105BD0E739499BDB \
    && curl -sSL https://get.rvm.io | bash -s stable

# Step 7: Ruby aur Rails 
ENV PATH="/home/abhishek/.rvm/bin:${PATH}"
RUN /bin/bash -l -c "rvm install 3.2.2 --binary && rvm use 3.2.2 --default"
RUN /bin/bash -l -c "gem install rails"

# Final Step: Terminal login shell ke saath start ho
CMD ["/bin/bash", "-l"]